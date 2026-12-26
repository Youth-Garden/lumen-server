import type { DefinitionEntity } from '../../../contexts/vocabulary/infrastructure/entities/definition.entity';
import type { WordEntity } from '../../../contexts/vocabulary/infrastructure/entities/word.entity';
import {
  WordRelationType,
  type WordRelationEntity,
} from '../../../contexts/vocabulary/infrastructure/entities/word-relation.entity';
import type { DatasetSense, DatasetWord } from '../../dataset/dataset.types';
import { termKey } from '../../dataset/ngsl';
import { findByTerm } from './find-word';
import {
  DefinitionFields,
  ExampleFields,
  hasEditedRelations,
  isReviewed,
  isSettled,
  isUnsourced,
  mergeDefinition,
  mergeWord,
  toExampleFields,
  WordFields,
} from './merge-word';
import { RowChanges } from './row-changes';
import type { SeedExclusions } from './seed-exclusions';

type Placed<Fields> = Fields & { orderIndex: number };
type RelationFields = Pick<
  WordRelationEntity,
  | 'sourceWordId'
  | 'definitionId'
  | 'targetWordId'
  | 'targetTerm'
  | 'relationType'
  | 'displayOrder'
>;

export class WordPlan {
  readonly words = new RowChanges<WordFields>();
  readonly definitions = new RowChanges<
    Placed<DefinitionFields> & { wordId: string }
  >();
  readonly examples = new RowChanges<
    Placed<ExampleFields> & { definitionId: string }
  >();
  readonly relations = new RowChanges<RelationFields>();
  readonly wordIds = new Map<string, string>();
  readonly withoutOwnPronunciation: string[] = [];
  // Stored words of which any part changes. Their version goes up.
  readonly changedWordIds = new Set<string>();

  countChanges(): number {
    return [this.definitions, this.examples, this.relations]
      .flatMap(({ added, changed, removed }) => [added, changed, removed])
      .reduce((total, rows) => total + rows.length, 0);
  }
}

export function planWords(
  stored: WordEntity[],
  dataset: DatasetWord[],
  exclusions: SeedExclusions,
): WordPlan {
  const plan = new WordPlan();
  const byLowerTerm = new Map(stored.map((word) => [termKey(word.term), word]));
  const matches = dataset.flatMap((data) => {
    const word = findByTerm(byLowerTerm, data.term);
    if (!word && exclusions.hasWord(data.term)) return [];
    const id = word?.createdBy
      ? word.id
      : plan.words.put(word, mergeWord(word, data));
    plan.wordIds.set(termKey(data.term), id);
    return [{ id, word, data }];
  });
  for (const { id, word, data } of matches) {
    // An admin added this word, so all of it belongs to them.
    if (word?.createdBy) {
      plan.words.kept++;
      continue;
    }
    const before = plan.countChanges();
    planDefinitions(plan, id, word, data, exclusions.hasContent(data.term));
    if (word && plan.countChanges() > before) plan.changedWordIds.add(id);
  }
  for (const { id } of plan.words.changed) plan.changedWordIds.add(id);
  return plan;
}

function planDefinitions(
  plan: WordPlan,
  wordId: string,
  word: WordEntity | undefined,
  data: DatasetWord,
  isContentClosed: boolean,
): void {
  const refs = new Set(data.senses.map((sense) => sense.ref));
  const stored = (word?.definitions ?? []).filter((definition) => {
    const isOutdated =
      !isContentClosed &&
      !isReviewed(definition) &&
      (definition.sourceRef === null
        ? word !== undefined && isUnsourced(word)
        : !refs.has(definition.sourceRef));
    if (isOutdated) plan.definitions.removed.push(definition.id);
    return !isOutdated;
  });
  const place = createPlacement(
    stored,
    word !== undefined && !isUnsourced(word) && Boolean(word.updatedBy),
  );
  const definitionIds = data.senses.map((sense, index) => {
    const definition = stored.find((item) => item.sourceRef === sense.ref);
    if (!definition && isContentClosed) return null;
    const definitionId = planDefinition(
      plan,
      wordId,
      definition,
      sense,
      place(definition, index),
    );
    if (definition && !definition.pronunciation && sense.pronunciation) {
      plan.withoutOwnPronunciation.push(`${data.term} (${sense.ref})`);
    }
    planExamples(plan, definitionId, definition, sense, isContentClosed);
    return definitionId;
  });
  if (!word || !hasEditedRelations(word)) {
    planRelations(plan, wordId, word, data, definitionIds);
  }
}

function planDefinition(
  plan: WordPlan,
  wordId: string,
  definition: DefinitionEntity | undefined,
  sense: DatasetSense,
  orderIndex: number,
): string {
  if (
    definition &&
    isSettled(definition, definition.definition.vi, sense.definition.vi)
  ) {
    plan.definitions.kept++;
    return definition.id;
  }
  return plan.definitions.put(definition, {
    ...mergeDefinition(definition, sense),
    wordId,
    orderIndex,
  });
}

function planExamples(
  plan: WordPlan,
  definitionId: string,
  definition: DefinitionEntity | undefined,
  sense: DatasetSense,
  isContentClosed: boolean,
): void {
  const refs = new Set(sense.examples.map((example) => example.ref));
  const stored = (definition?.examples ?? []).filter((example) => {
    const isOutdated =
      !isContentClosed &&
      !isReviewed(example) &&
      example.sourceRef !== null &&
      !refs.has(example.sourceRef);
    if (isOutdated) plan.examples.removed.push(example.id);
    return !isOutdated;
  });
  const place = createPlacement(stored, Boolean(definition?.updatedBy));
  sense.examples.forEach((data, index) => {
    const example = stored.find((item) => item.sourceRef === data.ref);
    if (!example && isContentClosed) return;
    const orderIndex = place(example, index);
    if (example && isSettled(example, example.sentence.vi, data.sentence.vi)) {
      plan.examples.kept++;
    } else {
      plan.examples.put(example, {
        ...toExampleFields(data),
        definitionId,
        orderIndex,
      });
    }
  });
}

// After an admin edit, stored items keep their place and new ones come last.
function createPlacement(
  stored: { orderIndex: number }[],
  keepsOrder: boolean,
): (item: { orderIndex: number } | undefined, index: number) => number {
  if (!keepsOrder) return (_, index) => index;
  let last = Math.max(-1, ...stored.map((item) => item.orderIndex));
  return (item) => item?.orderIndex ?? ++last;
}

function planRelations(
  plan: WordPlan,
  wordId: string,
  word: WordEntity | undefined,
  data: DatasetWord,
  definitionIds: (string | null)[],
): void {
  const refById = new Map(
    word?.definitions.map(({ id, sourceRef }) => [id, sourceRef]),
  );
  const stored = new Map(
    word?.relations.map((relation) => [
      relationKey(
        relation.definitionId && refById.get(relation.definitionId),
        relation.relationType,
        relation.targetTerm,
      ),
      relation,
    ]),
  );
  data.senses.forEach((sense, index) => {
    const definitionId = definitionIds[index];
    if (!definitionId) return;
    const relations = [
      ...sense.synonyms.map((term) => ({
        targetTerm: term,
        relationType: WordRelationType.SYNONYM,
      })),
      ...sense.antonyms.map((term) => ({
        targetTerm: term,
        relationType: WordRelationType.ANTONYM,
      })),
    ];
    relations.forEach(({ targetTerm, relationType }, displayOrder) => {
      const key = relationKey(sense.ref, relationType, targetTerm);
      plan.relations.put(stored.get(key), {
        sourceWordId: wordId,
        definitionId,
        targetWordId: plan.wordIds.get(termKey(targetTerm)) ?? null,
        targetTerm,
        relationType,
        displayOrder,
      });
      stored.delete(key);
    });
  });
  plan.relations.removed.push(...[...stored.values()].map(({ id }) => id));
}

function relationKey(
  ref: string | null | undefined,
  type: WordRelationType,
  term: string,
): string {
  return `${ref ?? ''}|${type}|${term}`;
}
