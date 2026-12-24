import { Inject } from '@nestjs/common';
import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { FlashcardReviewedEvent } from '../../../../shared/domain/events/flashcard-reviewed.event';
import { UserProgress } from '../../domain/aggregates/user-progress.aggregate';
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
    const flashcardIds = reviews.map((r) => r.flashcardId);

    const [flashcards, progressMap] = await Promise.all([
      this.flashcardRepo.findVisibleByIds(flashcardIds, userId),
      this.progressRepo.findManyByUserAndFlashcards(userId, flashcardIds),
    ]);

    if (flashcardIds.some((id) => !flashcards.has(id))) {
      throw new AppException(VocabEx.FlashcardNotFound);
    }

    const updatedProgresses = reviews.map((item) => {
      const {
        flashcardId,
        isCorrect,
        isFastTrackKnown,
        isFastTrackTempMemory,
        isResetToUnlearned,
      } = item;

      const progress =
        progressMap.get(flashcardId) ??
        UserProgress.create(userId, flashcardId);

      if (isResetToUnlearned) {
        progress.resetToUnlearned();
      } else if (isCorrect || isFastTrackKnown || isFastTrackTempMemory) {
        progress.reviewCorrect(isFastTrackKnown, isFastTrackTempMemory);
      } else {
        progress.reviewWrong();
      }

      return progress;
    });

    await this.progressRepo.saveAll(updatedProgresses);

    this.eventBus.publishAll(
      reviews.map(
        ({ flashcardId, isCorrect }) =>
          new FlashcardReviewedEvent(userId, flashcardId, isCorrect ? 1 : 0),
      ),
    );
  }
}
