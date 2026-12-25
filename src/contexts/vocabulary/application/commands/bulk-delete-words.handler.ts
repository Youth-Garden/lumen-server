import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { randomUUID } from 'crypto';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { BulkDeleteWordsCommand } from './bulk-delete-words.command';
import { toWordAuditSnapshot } from './word-audit-entry';

@CommandHandler(BulkDeleteWordsCommand)
export class BulkDeleteWordsHandler implements ICommandHandler<
  BulkDeleteWordsCommand,
  BulkResultResponseDto
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  async execute({
    wordIds,
    expectedLearners,
  }: BulkDeleteWordsCommand): Promise<BulkResultResponseDto> {
    return this.words.change(async (changes) => {
      const existing = await changes.findByIds(wordIds);
      const learners = await changes.countLearners(
        existing.map(({ id }) => id),
      );
      if (learners > expectedLearners) {
        throw new AppException(VocabEx.DeleteImpactChanged);
      }
      const batchId = randomUUID();
      await changes.deleteMany(
        existing,
        existing.map((word) => ({
          action: Permission.VOCABULARY_DELETE,
          targetType: AuditTargetType.WORD,
          targetId: word.id,
          targetLabel: word.term,
          before: toWordAuditSnapshot(word),
          after: null,
          batchId,
        })),
      );
      return {
        changed: existing.length,
        unchanged: wordIds.length - existing.length,
      };
    });
  }
}
