import { Inject } from '@nestjs/common';
import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { FlashcardsReviewedEvent } from '../../../../shared/domain/events/flashcards-reviewed.event';
import type { IFlashcardRepository } from '../../domain/repositories/flashcard.repository.interface';
import { FLASHCARD_REPOSITORY } from '../../domain/repositories/flashcard.repository.interface';
import type { IUserProgressRepository } from '../../domain/repositories/user-progress.repository.interface';
import { USER_PROGRESS_REPOSITORY } from '../../domain/repositories/user-progress.repository.interface';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { BatchReviewFlashcardsCommand } from './batch-review-flashcards.command';

@CommandHandler(BatchReviewFlashcardsCommand)
export class BatchReviewFlashcardsHandler implements ICommandHandler<
  BatchReviewFlashcardsCommand,
  void
> {
  constructor(
    @Inject(USER_PROGRESS_REPOSITORY)
    private readonly progressRepo: IUserProgressRepository,
    @Inject(FLASHCARD_REPOSITORY)
    private readonly flashcardRepo: IFlashcardRepository,
    private readonly eventBus: EventBus,
  ) {}

  async execute(command: BatchReviewFlashcardsCommand): Promise<void> {
    const { reviews, userId } = command;
    const reviewByCard = new Map(
      reviews.map((review) => [review.flashcardId, review]),
    );
    const flashcardIds = [...reviewByCard.keys()];

    const flashcards = await this.flashcardRepo.findVisibleByIds(
      flashcardIds,
      userId,
    );
    if (flashcardIds.some((id) => !flashcards.has(id))) {
      throw new AppException(VocabEx.FlashcardNotFound);
    }

    await this.progressRepo.updateMany(userId, flashcardIds, (progress) => {
      const review = reviewByCard.get(progress.flashcardId);
      if (review) progress.applyReview(review);
    });

    const studiedIds = reviews
      .filter((review) => !review.isResetToUnlearned)
      .map((review) => review.flashcardId);
    if (studiedIds.length > 0) {
      this.eventBus.publish(new FlashcardsReviewedEvent(userId, studiedIds));
    }
  }
}
