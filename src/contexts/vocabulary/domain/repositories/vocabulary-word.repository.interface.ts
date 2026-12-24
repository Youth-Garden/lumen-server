import type { AuditEntry } from '../../../../shared/application/ports/audit-log.writer';
import { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import { VocabularyWord } from '../aggregates/vocabulary-word.aggregate';

export const VOCABULARY_WORD_REPOSITORY = Symbol('VOCABULARY_WORD_REPOSITORY');

export const WORD_SORT_FIELDS = [
  'createdAt',
  'term',
  'cefrLevel',
  'frequencyRank',
] as const;
export type WordSortField = (typeof WORD_SORT_FIELDS)[number];

export interface IVocabularyWordRepository {
  save(word: VocabularyWord, audit: AuditEntry): Promise<void>;
  findById(id: string): Promise<VocabularyWord | null>;
  findByTerm(term: string): Promise<VocabularyWord | null>;
  findRandom(limit: number): Promise<VocabularyWord[]>;
  findAll(filter: {
    search?: string;
    sortBy?: WordSortField;
    sortOrder?: 'ASC' | 'DESC';
    cefrLevel?: string;
    partOfSpeech?: string;
    page: number;
    limit: number;
  }): Promise<PaginatedResult<VocabularyWord>>;
  delete(id: string, audit: AuditEntry): Promise<void>;
}
