import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import {
  type IWordMemoryRepository,
  WORD_MEMORY_REPOSITORY,
} from '../../domain/repositories/word-memory.repository.interface';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../ports/learner-calendar';
import { UndoReviewResponseDto } from '../responses/study-review.response.dto';
import { toWordMemory } from '../responses/word-memory.response.dto';
import { UndoReviewCommand } from './undo-review.command';

@CommandHandler(UndoReviewCommand)
export class UndoReviewHandler implements ICommandHandler<
  UndoReviewCommand,
  UndoReviewResponseDto
> {
  constructor(
    @Inject(WORD_MEMORY_REPOSITORY)
    private readonly memoryRepo: IWordMemoryRepository,
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
    @Inject(MemoryScheduler)
    private readonly scheduler: MemoryScheduler,
  ) {}

  async execute({
    userId,
    reviewId,
  }: UndoReviewCommand): Promise<UndoReviewResponseDto> {
    const now = new Date();
    const calendar = await this.calendars.findByUserId(userId);
    const time = calendar.getStudyTime(now);
    return this.memoryRepo.change(
      userId,
      { reviewIds: [reviewId] },
      ({ recorded }) => {
        const word = recorded.get(reviewId);
        if (!word) throw new AppException(VocabEx.ReviewNotFound);
        word.undo(reviewId, now);
        return {
          wordId: word.wordId,
          memory: toWordMemory(this.scheduler, word.state, time),
          nextIntervals: word.getNextIntervals(now),
        };
      },
    );
  }
}
