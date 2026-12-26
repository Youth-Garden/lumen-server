import type { DefinitionPronunciation } from '../../../contexts/vocabulary/domain/definition-pronunciation';
import { TranslationStatus } from '../../../shared/constants/enums';
import { type WordSources } from '../../../contexts/vocabulary/domain/types/word-source.type';
import type { DefinitionEntity } from '../../../contexts/vocabulary/infrastructure/entities/definition.entity';
import type { ExampleEntity } from '../../../contexts/vocabulary/infrastructure/entities/example.entity';
import type { WordEntity } from '../../../contexts/vocabulary/infrastructure/entities/word.entity';
import type {
  DatasetExample,
  DatasetSense,
  DatasetWord,
  SensePronunciation,
} from '../../dataset/dataset.types';

export type WordFields = Pick<
  WordEntity,
  | 'term'
  | 'phonetic'
  | 'phoneticUs'
  | 'phoneticUk'
  | 'audioUrl'
  | 'audioUsUrl'
  | 'audioUkUrl'
  | 'cefrLevel'
  | 'imageUrl'
  | 'frequencyRank'
  | 'sources'
>;

export type DefinitionFields = Pick<
  DefinitionEntity,
  | 'partOfSpeech'
  | 'definition'
  | 'source'
  | 'sourceRef'
  | 'translationSource'
  | 'translationStatus'
  | 'reviewReason'
  | 'pronunciation'
>;

export type ExampleFields = Pick<
  ExampleEntity,
  | 'sentence'
  | 'source'
  | 'sourceRef'
  | 'attribution'
  | 'translationStatus'
  | 'reviewReason'
>;

type ReviewedItem = Pick<DefinitionEntity, 'translationStatus'>;

const PRONUNCIATION_FIELDS = [
  'phoneticUs',
  'phoneticUk',
  'audioUsUrl',
  'audioUkUrl',
] as const;
const SOURCED_FIELDS = ['cefrLevel', ...PRONUNCIATION_FIELDS] as const;

const SEED_IMAGE = /^\/images\/vocabulary\//;
const NO_AUDIO = { audioUsUrl: null, audioUkUrl: null };

// Words from before the data set have no sources. Their content came from
// places Lumen may not use, so the data set replaces all of it.
export function isUnsourced(word: Pick<WordEntity, 'sources'>): boolean {
  return word.sources === null;
}

export function mergeWord(
  word: WordEntity | undefined,
  data: DatasetWord,
): WordFields {
  const values = { ...NO_AUDIO, ...data };
  const edited = word && !isUnsourced(word) ? word : undefined;
  const sources: WordSources = {};
  const fields: Partial<Record<(typeof SOURCED_FIELDS)[number], string>> = {};
  for (const field of SOURCED_FIELDS) {
    const ownValue = edited && !edited.sources?.[field] && edited[field];
    const value = ownValue || values[field];
    if (value) fields[field] = value;
    if (!ownValue && data.sources[field]) sources[field] = data.sources[field];
  }
  if (data.sources.relations && !(word && hasEditedRelations(word))) {
    sources.relations = data.sources.relations;
  }
  return {
    term: data.term,
    phonetic: edited?.phonetic ?? null,
    phoneticUs: fields.phoneticUs ?? null,
    phoneticUk: fields.phoneticUk ?? null,
    audioUrl: edited?.audioUrl ?? null,
    audioUsUrl: fields.audioUsUrl ?? null,
    audioUkUrl: fields.audioUkUrl ?? null,
    cefrLevel: fields.cefrLevel ?? null,
    imageUrl:
      edited && hasEditedImage(edited) ? edited.imageUrl : data.imageUrl,
    frequencyRank: data.frequencyRank,
    sources,
  };
}

export function hasEditedRelations(word: WordEntity): boolean {
  return (
    !isUnsourced(word) && !word.sources?.relations && word.relations.length > 0
  );
}

function hasEditedImage({ imageUrl, updatedBy }: WordEntity): boolean {
  return imageUrl ? !SEED_IMAGE.test(imageUrl) : Boolean(updatedBy);
}

export function mergeDefinition(
  definition: DefinitionEntity | undefined,
  sense: DatasetSense,
): DefinitionFields {
  return {
    partOfSpeech: sense.partOfSpeech,
    definition: sense.definition,
    source: sense.source,
    sourceRef: sense.ref,
    translationSource: sense.translationSource,
    translationStatus: sense.translationStatus,
    reviewReason: null,
    pronunciation: definition
      ? mergePronunciation(definition.pronunciation, sense.pronunciation)
      : sense.pronunciation && { ...NO_AUDIO, ...sense.pronunciation },
  };
}

// An empty pronunciation stays empty, because an admin may have removed it, and
// a value without a source was typed by an admin.
function mergePronunciation(
  current: DefinitionPronunciation | null,
  data: SensePronunciation | null,
): DefinitionPronunciation | null {
  if (!current) return null;
  const values: DefinitionPronunciation = {
    ...NO_AUDIO,
    ...(data ?? { phoneticUs: null, phoneticUk: null, sources: {} }),
  };
  const merged: DefinitionPronunciation = { ...current, sources: {} };
  for (const field of PRONUNCIATION_FIELDS) {
    if (!current.sources[field]) continue;
    merged[field] = values[field];
    const source = values.sources[field];
    if (source) merged.sources[field] = source;
  }
  return PRONUNCIATION_FIELDS.some((field) => merged[field]) ? merged : null;
}

export function toExampleFields(example: DatasetExample): ExampleFields {
  return {
    sentence: example.sentence,
    source: example.source,
    sourceRef: example.ref,
    attribution: example.attribution,
    translationStatus: example.translationStatus,
    reviewReason: null,
  };
}

export function isReviewed(item: ReviewedItem): boolean {
  return item.translationStatus === TranslationStatus.HUMAN_REVIEWED;
}

// A rejected translation stays rejected until the data set has another one.
export function isSettled(
  item: ReviewedItem,
  translation: string | undefined,
  meaning: string | undefined,
): boolean {
  return (
    isReviewed(item) ||
    (item.translationStatus === TranslationStatus.AI_REJECTED &&
      translation === meaning)
  );
}
