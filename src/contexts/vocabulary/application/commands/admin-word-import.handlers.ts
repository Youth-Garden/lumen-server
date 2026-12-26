import { Inject } from '@nestjs/common';
import {
  CommandHandler,
  ICommandHandler,
  IQueryHandler,
  QueryHandler,
} from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  buildWordImportPlan,
  ImportTranslationOrigin,
  MAX_PREVIEW_LIST,
} from '../../domain/word-csv';
import type { AdminWordFilter } from '../ports/admin-word.repository';
import {
  ADMIN_WORD_IMPORT_REPOSITORY,
  type IAdminWordImportRepository,
} from '../ports/admin-word-import.repository';
import {
  ImportCommitResponseDto,
  ImportPreviewResponseDto,
} from '../responses/admin-import.response.dto';

export class PreviewWordImportCommand {
  constructor(public readonly content: Buffer) {}
}

export class CommitWordImportCommand {
  constructor(
    public readonly content: Buffer,
    public readonly checksum: string,
    public readonly translationOrigin: ImportTranslationOrigin,
    public readonly folderId?: string,
    public readonly topicId?: string,
  ) {}
}

export class ExportAdminWordsQuery {
  constructor(public readonly filter: AdminWordFilter) {}
}

@CommandHandler(PreviewWordImportCommand)
export class PreviewWordImportHandler implements ICommandHandler<
  PreviewWordImportCommand,
  ImportPreviewResponseDto
> {
  constructor(
    @Inject(ADMIN_WORD_IMPORT_REPOSITORY)
    private readonly imports: IAdminWordImportRepository,
  ) {}

  async execute({
    content,
  }: PreviewWordImportCommand): Promise<ImportPreviewResponseDto> {
    const existing = await this.imports.findExistingTermsLower();
    const plan = buildWordImportPlan(content, existing);
    return {
      checksum: plan.checksum,
      newWords: plan.wordsToCreate.length,
      skipped: plan.skipped.slice(0, MAX_PREVIEW_LIST),
      skippedTotal: plan.skipped.length,
      errors: plan.errors.slice(0, MAX_PREVIEW_LIST),
      errorsTotal: plan.errors.length,
    };
  }
}

@CommandHandler(CommitWordImportCommand)
export class CommitWordImportHandler implements ICommandHandler<
  CommitWordImportCommand,
  ImportCommitResponseDto
> {
  constructor(
    @Inject(ADMIN_WORD_IMPORT_REPOSITORY)
    private readonly imports: IAdminWordImportRepository,
  ) {}

  async execute({
    content,
    checksum,
    translationOrigin,
    folderId,
    topicId,
  }: CommitWordImportCommand): Promise<ImportCommitResponseDto> {
    const existing = await this.imports.findExistingTermsLower();
    const plan = buildWordImportPlan(content, existing);
    if (plan.checksum !== checksum.toLowerCase()) {
      throw new AppException(VocabEx.ImportFileChanged);
    }
    if (plan.errors.length > 0) {
      throw new AppException(VocabEx.ImportHasErrors);
    }
    const result = await this.imports.commitImport({
      words: plan.wordsToCreate,
      translationOrigin,
      folderId,
      topicId,
    });
    return {
      created: result.created,
      skipped: plan.skipped.length + result.skipped,
    };
  }
}

@QueryHandler(ExportAdminWordsQuery)
export class ExportAdminWordsHandler implements IQueryHandler<
  ExportAdminWordsQuery,
  string
> {
  constructor(
    @Inject(ADMIN_WORD_IMPORT_REPOSITORY)
    private readonly imports: IAdminWordImportRepository,
  ) {}

  execute({ filter }: ExportAdminWordsQuery): Promise<string> {
    return this.imports.exportCsv(filter);
  }
}

export const ADMIN_WORD_IMPORT_HANDLERS = [
  PreviewWordImportHandler,
  CommitWordImportHandler,
  ExportAdminWordsHandler,
];
