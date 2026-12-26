import type { FlashcardEntity } from '../../../contexts/vocabulary/infrastructure/entities/flashcard.entity';
import type { FolderEntity } from '../../../contexts/vocabulary/infrastructure/entities/folder.entity';
import type { TopicEntity } from '../../../contexts/vocabulary/infrastructure/entities/topic.entity';
import type { DatasetFolder } from '../../dataset/dataset.types';
import { termKey } from '../../dataset/ngsl';
import { RowChanges } from './row-changes';
import type { SeedExclusions } from './seed-exclusions';
import { folderSeedId, topicSeedId } from './stable-id';

type FolderFields = Pick<
  FolderEntity,
  'name' | 'description' | 'category' | 'imageUrl' | 'isSystem' | 'authorId'
> &
  Partial<Pick<FolderEntity, 'createdAt'>>;
type TopicFields = Pick<
  TopicEntity,
  'folderId' | 'name' | 'imageUrl' | 'orderIndex'
>;
type CardFields = Pick<FlashcardEntity, 'folderId' | 'wordId' | 'topicId'>;

export interface StoredFolders {
  folders: FolderEntity[];
  topics: TopicEntity[];
  cards: FlashcardEntity[];
}

export class FolderPlan {
  readonly folders = new RowChanges<FolderFields>();
  readonly topics = new RowChanges<TopicFields>();
  readonly cards = new RowChanges<CardFields>();
}

// System folders belong to nobody. The column has no foreign key.
const NO_AUTHOR = '00000000-0000-0000-0000-000000000000';

// The old seed gave its folders random ids, and this one had another name.
const FORMER_NAMES = new Map([['TOEIC Advanced', 'Workplace English']]);

export function findFormerFolders(
  folders: FolderEntity[],
  dataset: DatasetFolder[],
): Map<string, string> {
  const ids = new Map(
    dataset.map((folder) => [folder.name.en, folderSeedId(folder.id)]),
  );
  const seedIds = new Set(ids.values());
  return new Map(
    folders
      .filter((folder) => !seedIds.has(folder.id) && !folder.createdBy)
      .flatMap((folder) => {
        const name = folder.name.en ?? '';
        const id = ids.get(FORMER_NAMES.get(name) ?? name);
        return id ? [[folder.id, id] as const] : [];
      }),
  );
}

export function planFolders(
  stored: StoredFolders,
  dataset: DatasetFolder[],
  wordIds: Map<string, string>,
  exclusions: SeedExclusions,
  now: Date,
): FolderPlan {
  const plan = new FolderPlan();
  const formerFolders = findFormerFolders(stored.folders, dataset);
  const folders = new Map(stored.folders.map((folder) => [folder.id, folder]));
  const topics = new Map(stored.topics.map((topic) => [topic.id, topic]));
  const cards = new Map(
    stored.cards.map((card) => {
      const folderId = formerFolders.get(card.folderId) ?? card.folderId;
      return [`${folderId}:${card.wordId}`, card];
    }),
  );

  dataset.forEach((data, index) => {
    const folderId = folderSeedId(data.id);
    const folder = folders.get(folderId);
    if (!folder && exclusions.hasFolder(folderId)) return;
    if (folder?.updatedBy) plan.folders.kept++;
    else {
      const fields = {
        name: data.name,
        description: data.description,
        category: data.category,
        imageUrl: data.imageUrl,
        isSystem: true,
        authorId: NO_AUTHOR,
      };
      // Folders are listed by creation time.
      const createdAt = new Date(now.getTime() + index);
      plan.folders.put(
        folder,
        folder ? fields : { ...fields, createdAt },
        folderId,
      );
    }
    data.topics.forEach(({ id, name, imageUrl, terms }, orderIndex) => {
      const topicId = topicSeedId(data.id, id);
      const topic = topics.get(topicId);
      topics.delete(topicId);
      const isRemoved = !topic && exclusions.hasTopic(topicId);
      if (isRemoved || topic?.updatedBy) plan.topics.kept++;
      else {
        plan.topics.put(
          topic,
          { folderId, name, imageUrl, orderIndex },
          topicId,
        );
      }
      for (const term of terms) {
        const wordId = wordIds.get(termKey(term));
        if (!wordId) {
          if (exclusions.hasWord(term)) continue;
          throw new Error(`"${term}" is in a topic but not a word`);
        }
        const key = `${folderId}:${wordId}`;
        const card = cards.get(key);
        cards.delete(key);
        if (!card && exclusions.hasCard(folderId, term)) continue;
        if (card?.updatedBy && card.folderId === folderId) plan.cards.kept++;
        else {
          plan.cards.put(card, {
            folderId,
            wordId,
            topicId: isRemoved ? null : topicId,
          });
        }
      }
    });
  });
  planLeftovers(plan, cards, topics, formerFolders);
  return plan;
}

// Cards stay even when their word left the data set: learners may study them.
function planLeftovers(
  plan: FolderPlan,
  cards: Map<string, FlashcardEntity>,
  topics: Map<string, TopicEntity>,
  formerFolders: Map<string, string>,
): void {
  const usedTopics = new Set<string | null>();
  for (const card of cards.values()) {
    const folderId = formerFolders.get(card.folderId);
    if (folderId) {
      plan.cards.put(card, { folderId, wordId: card.wordId, topicId: null });
    } else {
      plan.cards.kept++;
      usedTopics.add(card.topicId);
    }
  }
  for (const topic of topics.values()) {
    const isLumens = !topic.createdBy && !topic.updatedBy;
    if (isLumens && !usedTopics.has(topic.id))
      plan.topics.removed.push(topic.id);
  }
  plan.folders.removed.push(...formerFolders.keys());
}
