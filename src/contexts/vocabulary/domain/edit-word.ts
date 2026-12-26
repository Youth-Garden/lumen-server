import { randomUUID } from 'crypto';
import { isDeepStrictEqual } from 'util';
import { TranslationStatus } from '../../../shared/constants/enums';
import { invalidField } from '../../../shared/domain/exceptions';
import {
  editPronunciation,
  type PronunciationFields,
} from './definition-pronunciation';
import {
  isCefrLevelEstimated,
  type SourcedWordField,
} from './types/word-source.type';
import type {
  DefinitionContent,
  ExampleContent,
  RelatedWord,
  WordContent,
} from './word-content';

export interface TextInput {
  en: string;
  vi: string;
}

export interface ExampleInput {
  id?: string;
  sentence: TextInput;
}

export interface DefinitionInput {
  id?: string;
  partOfSpeech: string;
  definition: TextInput;
  pronunciation?: PronunciationFields | null;
  synonyms?: string[];
  antonyms?: string[];
  examples?: ExampleInput[];
}

/** Optional fields that are left out keep their value. */
export interface WordInput extends Partial<PronunciationFields> {
  term: string;
  cefrLevel?: string | null;
  confirmCefrLevel?: boolean;
  imageUrl?: string | null;
  definitions: DefinitionInput[];
}

export interface WordEdit {
  word: WordContent;
  /** Sourced content was removed or rewritten, so the seed must add no more. */
  closesContent: boolean;
  /** Files that this word did not use before. */
  newImages: string[];
  newAudio: string[];
}

type RelationList = 'synonyms' | 'antonyms';

const SOURCED_FIELDS = [
  'cefrLevel',
  'phoneticUs',
  'phoneticUk',
  'audioUsUrl',
  'audioUkUrl',
] as const satisfies readonly SourcedWordField[];

const toKey = (term: string): string => term.toLowerCase();

export function createEmptyWord(): WordContent {
  return {
    id: randomUUID(),
    version: 1,
    term: '',
    phoneticUs: null,
    phoneticUk: null,
    audioUsUrl: null,
    audioUkUrl: null,
    cefrLevel: null,
    imageUrl: null,
    sources: null,
    definitions: [],
  };
}

export function listRelatedTerms({ definitions }: WordInput): string[] {
  return definitions.flatMap(({ synonyms, antonyms }) => [
    ...(synonyms ?? []),
    ...(antonyms ?? []),
  ]);
}

/** `bank` holds the words of the word bank that the input names. */
export function editWord(
  current: WordContent,
  input: WordInput,
  bank: RelatedWord[],
): WordEdit {
  checkIds(
    input.definitions,
    current.definitions,
    (index) => `definitions.${index}.id`,
  );
  const words = new Map(
    bank
      .filter(({ id }) => id !== current.id)
      .map((word) => [toKey(word.term), word]),
  );
  const definitions = input.definitions.map((item, index) =>
    editDefinition(current, item, words, `definitions.${index}`),
  );
  if (definitions[0]?.pronunciation) {
    throw invalidField(
      'the first definition uses the pronunciation of the word',
      'definitions.0.pronunciation',
    );
  }

  const edited: WordContent = {
    ...current,
    term: input.term,
    phoneticUs: keepOr(current.phoneticUs, input.phoneticUs),
    phoneticUk: keepOr(current.phoneticUk, input.phoneticUk),
    audioUsUrl: keepOr(current.audioUsUrl, input.audioUsUrl),
    audioUkUrl: keepOr(current.audioUkUrl, input.audioUkUrl),
    cefrLevel: keepOr(current.cefrLevel, input.cefrLevel),
    imageUrl: keepOr(current.imageUrl, input.imageUrl),
    definitions,
  };
  const word = {
    ...edited,
    sources: editSources(current, edited, input.confirmCefrLevel === true),
  };

  return {
    word,
    closesContent: hasClosedContent(current.definitions, definitions),
    newImages: findNew([current.imageUrl], [word.imageUrl]),
    newAudio: findNew(listAudio(current), listAudio(word)),
  };
}

function keepOr<T>(current: T, next: T | undefined): T {
  return next === undefined ? current : next;
}

function checkIds(
  inputs: { id?: string }[],
  stored: { id: string }[],
  toField: (index: number) => string,
): void {
  const unused = new Set(stored.map(({ id }) => id));
  inputs.forEach(({ id }, index) => {
    if (id && !unused.delete(id)) {
      throw invalidField('must be an item of this word, once', toField(index));
    }
  });
}

function editDefinition(
  word: WordContent,
  input: DefinitionInput,
  bank: Map<string, RelatedWord>,
  path: string,
): DefinitionContent {
  const current = word.definitions.find(({ id }) => id === input.id);
  const text = editText(
    current?.definition,
    input.definition,
    `${path}.definition.vi`,
  );
  if (input.examples) {
    checkIds(
      input.examples,
      current?.examples ?? [],
      (index) => `${path}.examples.${index}.id`,
    );
  }
  return {
    id: current?.id ?? randomUUID(),
    partOfSpeech: input.partOfSpeech,
    definition: text.value,
    source: text.isRewritten ? null : (current?.source ?? null),
    sourceRef: text.isRewritten ? null : (current?.sourceRef ?? null),
    translationSource: text.isTranslated
      ? null
      : (current?.translationSource ?? null),
    ...editStatus(current, text.isTranslated),
    pronunciation: editOwnPronunciation(word, current, input.pronunciation),
    synonyms: editRelations('synonyms', current, input, bank, path),
    antonyms: editRelations('antonyms', current, input, bank, path),
    examples: input.examples
      ? input.examples.map((example, index) =>
          editExample(
            current?.examples.find(({ id }) => id === example.id),
            example,
            `${path}.examples.${index}`,
          ),
        )
      : (current?.examples ?? []),
  };
}

function editExample(
  current: ExampleContent | undefined,
  input: ExampleInput,
  path: string,
): ExampleContent {
  const text = editText(
    current?.sentence,
    input.sentence,
    `${path}.sentence.vi`,
  );
  return {
    id: current?.id ?? randomUUID(),
    sentence: text.value,
    source: text.isRewritten ? null : (current?.source ?? null),
    sourceRef: text.isRewritten ? null : (current?.sourceRef ?? null),
    attribution: text.isRewritten ? null : (current?.attribution ?? null),
    ...editStatus(current, text.isTranslated),
  };
}

function editText(
  current: { en?: string; vi?: string } | undefined,
  { en, vi }: TextInput,
  viField: string,
) {
  if (!vi && (!current || current.vi)) {
    throw invalidField('must not be empty', viField);
  }
  const isRewritten = current?.en !== en;
  const isTranslated = (current?.vi ?? '') !== vi;
  return {
    value: current && !isRewritten && !isTranslated ? current : { en, vi },
    isRewritten,
    isTranslated,
  };
}

function editStatus(
  current:
    Pick<ExampleContent, 'translationStatus' | 'reviewReason'> | undefined,
  isTranslated: boolean,
): Pick<ExampleContent, 'translationStatus' | 'reviewReason'> {
  if (isTranslated || !current) {
    return {
      translationStatus: TranslationStatus.HUMAN_REVIEWED,
      reviewReason: null,
    };
  }
  const { translationStatus, reviewReason } = current;
  return { translationStatus, reviewReason };
}

function editOwnPronunciation(
  word: WordContent,
  current: DefinitionContent | undefined,
  input: PronunciationFields | null | undefined,
) {
  if (input === undefined) return current?.pronunciation ?? null;
  if (input === null) return null;
  return editPronunciation(
    input,
    word.definitions.flatMap(({ pronunciation }) => pronunciation ?? []),
  );
}

function editRelations(
  list: RelationList,
  current: DefinitionContent | undefined,
  input: DefinitionInput,
  bank: Map<string, RelatedWord>,
  path: string,
): RelatedWord[] {
  const stored = current?.[list] ?? [];
  return (
    input[list]?.map((term, index) => {
      const word =
        stored.find((item) => toKey(item.term) === toKey(term)) ??
        bank.get(toKey(term));
      if (!word) {
        throw invalidField(
          'must be another word of the word bank',
          `${path}.${list}.${index}`,
        );
      }
      return word;
    }) ?? stored
  );
}

function editSources(
  current: WordContent,
  edited: WordContent,
  confirmsLevel: boolean,
): WordContent['sources'] {
  if (!current.sources) return null;
  const sources = { ...current.sources };
  for (const field of SOURCED_FIELDS) {
    if (current[field] !== edited[field]) delete sources[field];
  }
  // Without its source, the seed leaves the confirmed level alone.
  if (confirmsLevel && isCefrLevelEstimated(sources)) delete sources.cefrLevel;
  if (hasEditedRelations(current.definitions, edited.definitions)) {
    delete sources.relations;
  }
  return sources;
}

function hasEditedRelations(
  before: DefinitionContent[],
  after: DefinitionContent[],
): boolean {
  return after.some((definition) => {
    const current = before.find(({ id }) => id === definition.id);
    return (['synonyms', 'antonyms'] as const).some(
      (list) => !isDeepStrictEqual(current?.[list] ?? [], definition[list]),
    );
  });
}

function hasClosedContent(
  before: DefinitionContent[],
  after: DefinitionContent[],
): boolean {
  const listItems = (definitions: DefinitionContent[]) =>
    definitions.flatMap((definition) => [definition, ...definition.examples]);
  const refs = new Map(
    listItems(after).map(({ id, sourceRef }) => [id, sourceRef]),
  );
  return listItems(before).some(
    ({ id, sourceRef }) => sourceRef !== null && !refs.get(id),
  );
}

function listAudio(word: WordContent): (string | null)[] {
  return [word, ...word.definitions.flatMap((item) => item.pronunciation ?? [])]
    .map(({ audioUsUrl, audioUkUrl }) => [audioUsUrl, audioUkUrl])
    .flat();
}

function findNew(before: (string | null)[], after: (string | null)[]) {
  return [
    ...new Set(
      after.filter(
        (url): url is string => url !== null && !before.includes(url),
      ),
    ),
  ];
}
