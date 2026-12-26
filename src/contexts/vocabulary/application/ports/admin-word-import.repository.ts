import type {
  ImportTranslationOrigin,
  PlannedImportWord,
} from '../../domain/word-csv';
import type { AdminWordFilter } from './admin-word.repository';

export const ADMIN_WORD_IMPORT_REPOSITORY = Symbol(
  'ADMIN_WORD_IMPORT_REPOSITORY',
);

export interface CommitWordImportInput {
  words: PlannedImportWord[];
  translationOrigin: ImportTranslationOrigin;
  folderId?: string;
  topicId?: string;
}

export interface IAdminWordImportRepository {
  findExistingTermsLower(): Promise<Set<string>>;
  commitImport(
    input: CommitWordImportInput,
  ): Promise<{ created: number; skipped: number }>;
  exportCsv(filter: AdminWordFilter): Promise<string>;
}
