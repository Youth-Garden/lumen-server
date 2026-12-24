import { CommandHandler, ICommandHandler, EventBus } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { ReviewFlashcardCommand } from './review-flashcard.command';
import type { IUserProgressRepository } from '../../domain/repositories/user-progress.repository.interface';
import { USER_PROGRESS_REPOSITORY } from '../../domain/repositories/user-progress.repository.interface';
import type { IFlashcardRepository } from '../../domain/repositories/flashcard.repository.interface';
import { FLASHCARD_REPOSITORY } from '../../domain/repositories/flashcard.repository.interface';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { FlashcardsReviewedEvent } from '../../../../shared/domain/events/flashcards-reviewed.event';

@CommandHandler(ReviewFlashcardCommand)
export class ReviewFlashcardHandler implements ICommandHandler<
  ReviewFlashcardCommand,
  void
> {
  constructor(
    @Inject(USER_PROGRESS_REPOSITORY)
    private readonly progressRepo: IUserProgressRepository,
    @Inject(FLASHCARD_REPOSITORY)
    private readonly flashcardRepo: IFlashcardRepository,
    private readonly eventBus: EventBus,
  ) {}

  async execute(command: ReviewFlashcardCommand): Promise<void> {
    const { flashcardId, userId } = command;

    const flashcards = await this.flashcardRepo.findVisibleByIds(
      [flashcardId],
      userId,
    );
    if (!flashcards.has(flashcardId)) {
      throw new AppException(VocabEx.FlashcardNotFound);
    }

    await this.progressRepo.updateMany(userId, [flashcardId], (progress) =>
      progress.applyReview(command),
    );

    if (!command.isResetToUnlearned) {
      this.eventBus.publish(new FlashcardsReviewedEvent(userId, [flashcardId]));
    }
  }
}
