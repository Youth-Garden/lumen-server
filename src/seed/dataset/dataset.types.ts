import type { Locale } from '../../shared/domain/types/translation.type';
import type { TranslationStatus } from '../../shared/constants/enums';
import type {
  ExampleAttribution,
  WordFieldSource,
  WordSources,
} from '../../contexts/vocabulary/domain/types/word-source.type';

export type BilingualText = Record<Locale, string>;

export enum PartOfSpeech {
  NOUN = 'noun',
  VERB = 'verb',
  ADJECTIVE = 'adjective',
  ADVERB = 'adverb',
  PREPOSITION = 'preposition',
  CONJUNCTION = 'conjunction',
  PRONOUN = 'pronoun',
  DETERMINER = 'determiner',
  INTERJECTION = 'interjection',
  NUMERAL = 'numeral',
  PHRASE = 'phrase',
}

export enum WordListId {
  NGSL = 'ngsl',
  SPOKEN = 'ngsl-spoken',
  FOUNDATION = 'ndl',
  ACADEMIC = 'nawl',
  BUSINESS = 'bsl',
  WORKPLACE = 'tsl',
}

export interface DatasetExample {
  ref: string;
  sentence: BilingualText;
  source: string;
  attribution: ExampleAttribution;
  translationStatus: TranslationStatus;
}

export interface SensePronunciation {
  phoneticUs: string | null;
  phoneticUk: string | null;
  sources: { phoneticUs?: WordFieldSource; phoneticUk?: WordFieldSource };
}

export interface DatasetSense {
  ref: string;
  partOfSpeech: PartOfSpeech;
  pronunciation: SensePronunciation | null;
  definition: BilingualText;
  source: string;
  translationSource: string;
  translationStatus: TranslationStatus;
  synonyms: string[];
  antonyms: string[];
  examples: DatasetExample[];
}

export interface DatasetWord {
  term: string;
  frequencyRank: number | null;
  cefrLevel: string | null;
  phoneticUs: string | null;
  phoneticUk: string | null;
  imageUrl: string | null;
  sources: WordSources;
  topicId: string;
  lists: Partial<Record<WordListId, number | null>>;
  senses: DatasetSense[];
}

export interface DatasetTopic {
  id: string;
  name: BilingualText;
  imageUrl: string;
  terms: string[];
}

export interface DatasetFolder {
  id: WordListId;
  name: BilingualText;
  description: BilingualText;
  category: BilingualText;
  imageUrl: string;
  topics: DatasetTopic[];
}

export interface MissingData {
  cefrLevel: string[];
  phoneticUs: string[];
  phoneticUk: string[];
  examples: { term: string; found: number }[];
}
