import type { AuditEntry } from '../../../../shared/application/ports/audit-log.writer';
import type { TranslationStatus } from '../../../../shared/constants/enums';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { DefinitionPronunciation } from '../../domain/definition-pronunciation';
import type {
  ReviewItemType,
  ReviewItemUpdate,
  ReviewQueueStatus,
  ReviewTargetItem,
} from '../../domain/review-content';
import type { CefrLevel } from '../../domain/types/cefr-level';
import type { NO_LEVEL } from './admin-word.repository';

export const ADMIN_REVIEW_REPOSITORY = Symbol('ADMIN_REVIEW_REPOSITORY');

export interface AdminReviewPageFilter {
  status: ReviewQueueStatus;
  level?: (CefrLevel | typeof NO_LEVEL)[];
  folderId?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface AdminReviewExample {
  id: string;
  sentence: I18nString;
  source: string | null;
  translationStatus: TranslationStatus | null;
  reviewReason: string | null;
}

export interface AdminReviewItem {
  definitionId: string;
  word: {
    id: string;
    term: string;
    phoneticUs: string | null;
    phoneticUk: string | null;
    cefrLevel: string | null;
  };
  partOfSpeech: string;
  definition: I18nString;
  pronunciation: DefinitionPronunciation | null;
  source: string | null;
  translationStatus: TranslationStatus | null;
  reviewReason: string | null;
  examples: AdminReviewExample[];
}

export interface AdminContentSummary {
  words: number;
  waiting: number;
  rejected: number;
  missing: {
    ipa: number;
    audio: number;
    image: number;
    example: number;
  };
}

export interface ReviewChanges {
  findTargets(
    items: { type: ReviewItemType; id: string }[],
  ): Promise<Map<string, ReviewTargetItem>>;
  applyUpdates(updates: ReviewItemUpdate[], audit: AuditEntry[]): Promise<void>;
}

export interface IAdminReviewRepository {
  findReviewPage(
    filter: AdminReviewPageFilter,
  ): Promise<PaginatedResult<AdminReviewItem>>;
  getContentSummary(): Promise<AdminContentSummary>;
  change<T>(work: (changes: ReviewChanges) => Promise<T>): Promise<T>;
}
