import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { randomUUID } from 'crypto';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import { applyReviewDecision } from '../../domain/review-content';
import {
  ADMIN_REVIEW_REPOSITORY,
  type IAdminReviewRepository,
} from '../ports/admin-review.repository';
import { SubmitReviewsCommand } from './submit-reviews.command';

@CommandHandler(SubmitReviewsCommand)
export class SubmitReviewsHandler implements ICommandHandler<
  SubmitReviewsCommand,
  BulkResultResponseDto
> {
  constructor(
    @Inject(ADMIN_REVIEW_REPOSITORY)
    private readonly reviews: IAdminReviewRepository,
  ) {}

  execute({ input }: SubmitReviewsCommand): Promise<BulkResultResponseDto> {
    return this.reviews.change(async (changes) => {
      const targets = await changes.findTargets(input.items);
      const { updates, unchanged } = applyReviewDecision(input, targets);
      const batchId = updates.length > 1 ? randomUUID() : undefined;
      await changes.applyUpdates(
        updates,
        updates.map((update) => ({
          action: Permission.VOCABULARY_REVIEW,
          targetType: AuditTargetType.WORD,
          targetId: update.wordId,
          targetLabel: update.wordTerm,
          before: {
            itemType: update.type,
            itemId: update.id,
            ...update.before,
          },
          after: {
            itemType: update.type,
            itemId: update.id,
            vi: update.after.vi,
            translationStatus: update.after.translationStatus,
            reviewReason: update.after.reviewReason,
          },
          batchId,
        })),
      );
      return { changed: updates.length, unchanged };
    });
  }
}
