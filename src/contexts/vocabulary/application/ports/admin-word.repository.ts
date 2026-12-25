import type { AuditEntry } from '../../../../shared/application/ports/audit-log.writer';
import type { TranslationStatus } from '../../../../shared/constants/enums';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { CefrLevel } from '../../domain/types/cefr-level';
import type { RelatedWord, WordContent } from '../../domain/word-content';

export const ADMIN_WORD_REPOSITORY = Symbol('ADMIN_WORD_REPOSITORY');

export const NO_LEVEL = 'NONE';

export enum MissingItem {
  IPA = 'IPA',
  AUDIO = 'AUDIO',
  IMAGE = 'IMAGE',
  DEFINITION = 'DEFINITION',
  EXAMPLE = 'EXAMPLE',
  CEFR = 'CEFR',
}

export const ADMIN_WORD_SORTS = [
  'term',
  '-term',
  'cefrLevel',
  '-cefrLevel',
  'frequencyRank',
  '-frequencyRank',
  'updatedAt',
  '-updatedAt',
] as const;
export type AdminWordSort = (typeof ADMIN_WORD_SORTS)[number];

/** Values of one filter are joined by "or", different filters by "and". */
export interface AdminWordFilter {
  search?: string;
  level?: (CefrLevel | typeof NO_LEVEL)[];
  status?: TranslationStatus[];
  missing?: MissingItem[];
  folderId?: string;
  topicId?: string;
}

export interface AdminWordPage extends AdminWordFilter {
  sort: AdminWordSort;
  page: number;
  limit: number;
}

export type WordSelection =
  { ids: string[] } | { filter: AdminWordFilter; expectedTotal: number };

export interface AdminWordItem {
  id: string;
  term: string;
  phoneticUs: string | null;
  phoneticUk: string | null;
  cefrLevel: string | null;
  isCefrEstimated: boolean;
  partOfSpeech: string | null;
  meaning: I18nString | null;
  /** The status that needs most attention. */
  translationStatus: TranslationStatus | null;
  missing: MissingItem[];
  updatedAt: Date;
  version: number;
}

export interface WordFolder {
  id: string;
  name: I18nString;
  topicId: string | null;
  topicName: I18nString | null;
}

export interface WordChange {
  /** Null when the word is new. */
  before: WordContent | null;
  after: WordContent;
  closesContent: boolean;
  audit: AuditEntry;
}

export interface SelectedWord {
  id: string;
  term: string;
  cefrLevel: string | null;
}

export interface WordDeleteImpact {
  folders: number;
  privateFolders: number;
  learners: number;
}

/** Changes in one transaction. Words that are read stay locked until its end. */
export interface WordChanges {
  findById(id: string): Promise<WordContent | null>;
  findByIds(ids: string[]): Promise<WordContent[]>;
  findByTerms(terms: string[]): Promise<RelatedWord[]>;
  /** Throws unless every address is a file of the media library. */
  requireMedia(images: string[], audio: string[]): Promise<void>;
  select(selection: WordSelection): Promise<SelectedWord[]>;
  countLearners(wordIds: string[]): Promise<number>;
  save(change: WordChange): Promise<void>;
  deleteMany(words: WordContent[], audit: AuditEntry[]): Promise<void>;
  setLevel(
    wordIds: string[],
    level: CefrLevel | null,
    audit: AuditEntry[],
  ): Promise<void>;
}

export interface IAdminWordRepository {
  findPage(page: AdminWordPage): Promise<PaginatedResult<AdminWordItem>>;
  findById(id: string): Promise<WordContent | null>;
  exists(id: string): Promise<boolean>;
  findSystemFolders(wordId: string): Promise<WordFolder[]>;
  findImpact(wordIds: string[]): Promise<WordDeleteImpact>;
  change<T>(work: (changes: WordChanges) => Promise<T>): Promise<T>;
}
