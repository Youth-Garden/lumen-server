import type { TranslationStatus } from '../../../shared/constants/enums';
import type { I18nString } from '../../../shared/domain/types/translation.type';
import type {
  DefinitionPronunciation,
  PronunciationFields,
} from './definition-pronunciation';
import type { ExampleAttribution, WordSources } from './types/word-source.type';

export interface RelatedWord {
  /** Null when the word bank does not have the word. */
  id: string | null;
  term: string;
}

export interface ExampleContent {
  id: string;
  sentence: I18nString;
  source: string | null;
  sourceRef: string | null;
  attribution: ExampleAttribution | null;
  translationStatus: TranslationStatus | null;
  reviewReason: string | null;
}

export interface DefinitionContent {
  id: string;
  partOfSpeech: string;
  definition: I18nString;
  source: string | null;
  sourceRef: string | null;
  translationSource: string | null;
  translationStatus: TranslationStatus | null;
  reviewReason: string | null;
  pronunciation: DefinitionPronunciation | null;
  synonyms: RelatedWord[];
  antonyms: RelatedWord[];
  examples: ExampleContent[];
}

/** A word as staff edit it. The order of the lists is the display order. */
export interface WordContent extends PronunciationFields {
  id: string;
  version: number;
  term: string;
  cefrLevel: string | null;
  imageUrl: string | null;
  sources: WordSources | null;
  definitions: DefinitionContent[];
}
