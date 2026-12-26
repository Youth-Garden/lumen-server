import {
  type EntityManager,
  type EntityTarget,
  In,
  type ObjectLiteral,
} from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { DefinitionEntity } from '../../../contexts/vocabulary/infrastructure/entities/definition.entity';
import { ExampleEntity } from '../../../contexts/vocabulary/infrastructure/entities/example.entity';
import { FlashcardEntity } from '../../../contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../../contexts/vocabulary/infrastructure/entities/folder.entity';
import { SeedExclusionEntity } from '../../../contexts/vocabulary/infrastructure/entities/seed-exclusion.entity';
import { SeedVersionEntity } from '../../../contexts/vocabulary/infrastructure/entities/seed-version.entity';
import { TopicEntity } from '../../../contexts/vocabulary/infrastructure/entities/topic.entity';
import { WordRelationEntity } from '../../../contexts/vocabulary/infrastructure/entities/word-relation.entity';
import { WordEntity } from '../../../contexts/vocabulary/infrastructure/entities/word.entity';
import type { SeedOptions } from '../../support/run-seed-command';
import { loadDataset, SeedDataset } from './load-dataset';
import {
  findFormerFolders,
  FolderPlan,
  planFolders,
  StoredFolders,
} from './plan-folders';
import { planWords, WordPlan } from './plan-words';
import type { RowChanges } from './row-changes';
import { SeedExclusions } from './seed-exclusions';
import { folderSeedId } from './stable-id';

const SEED_NAME = 'Lumen vocabulary';
const SEED_LOCK = 'lumen-vocabulary-seed';
// Postgres allows 65,535 parameters in one statement.
const ROWS_PER_STATEMENT = 1000;

export async function seedVocabulary(
  manager: EntityManager,
  { dryRun }: SeedOptions,
  dataset: SeedDataset = loadDataset(),
): Promise<void> {
  await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
    SEED_LOCK,
  ]);
  const exclusions = new SeedExclusions(
    await manager.getRepository(SeedExclusionEntity).find(),
  );
  const words = planWords(await readWords(manager), dataset.words, exclusions);
  const folders = planFolders(
    await readFolders(manager, dataset),
    dataset.folders,
    words.wordIds,
    exclusions,
    new Date(),
  );
  if (!dryRun) {
    await writeWords(manager, words);
    await writeFolders(manager, folders);
    await recordVersion(manager, dataset);
  }
  report(words, folders);
}

async function readWords(manager: EntityManager): Promise<WordEntity[]> {
  const words = await manager.getRepository(WordEntity).find();
  const definitions = await manager.getRepository(DefinitionEntity).find();
  const examples = await manager.getRepository(ExampleEntity).find();
  const relations = await manager.getRepository(WordRelationEntity).find();
  const examplesOf = groupBy(examples, (item) => item.definitionId);
  const definitionsOf = groupBy(definitions, (item) => item.wordId);
  const relationsOf = groupBy(relations, (item) => item.sourceWordId);
  for (const definition of definitions) {
    definition.examples = examplesOf.get(definition.id) ?? [];
  }
  for (const word of words) {
    word.definitions = definitionsOf.get(word.id) ?? [];
    word.relations = relationsOf.get(word.id) ?? [];
  }
  return words;
}

async function readFolders(
  manager: EntityManager,
  dataset: SeedDataset,
): Promise<StoredFolders> {
  const folders = await manager
    .getRepository(FolderEntity)
    .findBy({ isSystem: true });
  const folderId = In([
    ...dataset.folders.map((folder) => folderSeedId(folder.id)),
    ...findFormerFolders(folders, dataset.folders).keys(),
  ]);
  return {
    folders,
    topics: await manager.getRepository(TopicEntity).findBy({ folderId }),
    cards: await manager.getRepository(FlashcardEntity).findBy({ folderId }),
  };
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

async function writeWords(
  manager: EntityManager,
  plan: WordPlan,
): Promise<void> {
  await write(manager, WordEntity, plan.words);
  await write(manager, DefinitionEntity, plan.definitions);
  await write(manager, ExampleEntity, plan.examples);
  await write(manager, WordRelationEntity, plan.relations);
  await raiseVersion(manager, WordEntity, [...plan.changedWordIds]);
}

// Cards move out of the old folders before those are removed.
async function writeFolders(
  manager: EntityManager,
  { folders, topics, cards }: FolderPlan,
): Promise<void> {
  await upsert(manager, FolderEntity, [...folders.added, ...folders.changed]);
  await upsert(manager, TopicEntity, [...topics.added, ...topics.changed]);
  await write(manager, FlashcardEntity, cards);
  await remove(manager, TopicEntity, topics.removed);
  await remove(manager, FolderEntity, folders.removed);
  await raiseVersion(manager, FolderEntity, idsOf(folders.changed));
  await raiseVersion(manager, TopicEntity, idsOf(topics.changed));
}

// An editor opened before the load must not overwrite what it changed.
async function raiseVersion(
  manager: EntityManager,
  entity: EntityTarget<WordEntity | FolderEntity | TopicEntity>,
  ids: string[],
): Promise<void> {
  if (ids.length > 0) {
    await manager
      .getRepository(entity)
      .increment({ id: In(ids) }, 'version', 1);
  }
}

function idsOf(rows: { id: string }[]): string[] {
  return rows.map((row) => row.id);
}

async function write<Entity extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<Entity>,
  changes: RowChanges<QueryDeepPartialEntity<Entity>>,
): Promise<void> {
  await remove(manager, entity, changes.removed);
  await upsert(manager, entity, [...changes.added, ...changes.changed]);
}

async function upsert<Entity extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<Entity>,
  rows: QueryDeepPartialEntity<Entity>[],
): Promise<void> {
  for (let start = 0; start < rows.length; start += ROWS_PER_STATEMENT) {
    await manager
      .getRepository(entity)
      .upsert(rows.slice(start, start + ROWS_PER_STATEMENT), ['id']);
  }
}

async function remove<Entity extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<Entity>,
  ids: string[],
): Promise<void> {
  if (ids.length > 0) await manager.getRepository(entity).delete(ids);
}

async function recordVersion(
  manager: EntityManager,
  { version, checksum, words, folders }: SeedDataset,
): Promise<void> {
  const repository = manager.getRepository(SeedVersionEntity);
  const [latest] = await repository.find({
    where: { name: SEED_NAME },
    order: { createdAt: 'DESC' },
    take: 1,
  });
  if (latest?.metadata?.checksum === checksum) return;
  await repository.insert({
    version,
    name: SEED_NAME,
    folderCount: folders.length,
    wordCount: words.length,
    flashcardCount: folders
      .flatMap((folder) => folder.topics)
      .reduce((total, topic) => total + topic.terms.length, 0),
    metadata: { checksum },
  });
}

function report(words: WordPlan, folders: FolderPlan): void {
  const tables: [string, RowChanges<object>][] = [
    ['Words', words.words],
    ['Definitions', words.definitions],
    ['Examples', words.examples],
    ['Relations', words.relations],
    ['Folders', folders.folders],
    ['Topics', folders.topics],
    ['Flashcards', folders.cards],
  ];
  for (const [name, { added, changed, kept, removed }] of tables) {
    console.log(
      `${name}: ${added.length} added, ${changed.length} changed, ${kept} kept, ${removed.length} removed.`,
    );
  }
  if (words.withoutOwnPronunciation.length > 0) {
    console.log(
      `Own pronunciation left empty on: ${words.withoutOwnPronunciation.join(', ')}`,
    );
  }
}
