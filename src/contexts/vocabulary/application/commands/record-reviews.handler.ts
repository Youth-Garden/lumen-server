import { Inject } from '@nestjs/common';
import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import {
  StudiedWord,
  WordsStudiedEvent,
} from '../../../../shared/domain/events/words-studied.event';
import { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import type { StudyTime } from '../../domain/memory/memory-state';
import { compareReviews } from '../../domain/memory/review';
import { RecordOutcome, WordMemory } from '../../domain/memory/word-memory';
import {
  type IWordMemoryRepository,
  WORD_MEMORY_REPOSITORY,
  type WordMemories,
} from '../../domain/repositories/word-memory.repository.interface';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
  type LearnerCalendar,
} from '../ports/learner-calendar';
import {
  RecordReviewsResponseDto,
  ReviewOutcome,
  ReviewResultDto,
  SkipReason,
} from '../responses/study-review.response.dto';
import { toWordMemory } from '../responses/word-memory.response.dto';
import { RecordReviewsCommand, ReviewInput } from './record-reviews.command';

type Outcome = Pick<ReviewResultDto, 'outcome' | 'reason'>;

@CommandHandler(RecordReviewsCommand)
export class RecordReviewsHandler implements ICommandHandler<
  RecordReviewsCommand,
  RecordReviewsResponseDto
> {
  constructor(
    @Inject(WORD_MEMORY_REPOSITORY)
    private readonly memoryRepo: IWordMemoryRepository,
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
    @Inject(MemoryScheduler)
    private readonly scheduler: MemoryScheduler,
    private readonly eventBus: EventBus,
  ) {}

  async execute({
    userId,
    sentAt,
    reviews,
  }: RecordReviewsCommand): Promise<RecordReviewsResponseDto> {
    const receivedAt = new Date();
    const calendar = await this.calendars.findByUserId(userId);
    const time = calendar.getStudyTime(receivedAt);
    const corrected = reviews.map((review) => ({
      ...review,
      reviewedAt: correctTime(review.reviewedAt, sentAt, receivedAt, calendar),
    }));

    const { results, studied } = await this.memoryRepo.change(
      userId,
      {
        wordIds: [...new Set(corrected.map(({ wordId }) => wordId))],
        reviewIds: corrected.map(({ id }) => id),
      },
      (memories) => {
        const studied: StudiedWord[] = [];
        const outcomes = new Map<string, Outcome>();
        for (const review of [...corrected].sort(compareReviews)) {
          outcomes.set(
            review.id,
            this.record(review, receivedAt, calendar, memories, studied),
          );
        }
        const results = corrected.map((review) =>
          this.toResult(
            review,
            outcomes,
            memories.visible.get(review.wordId),
            time,
          ),
        );
        return { results, studied };
      },
    );

    if (studied.length > 0) {
      this.eventBus.publish(new WordsStudiedEvent(userId, studied));
    }
    return { results };
  }

  private record(
    { id, wordId, reviewedAt, evidence }: ReviewInput,
    receivedAt: Date,
    calendar: LearnerCalendar,
    { visible, recorded }: WordMemories,
    studied: StudiedWord[],
  ): Outcome {
    if (recorded.has(id)) {
      return { outcome: ReviewOutcome.DUPLICATE, reason: null };
    }
    const word = visible.get(wordId);
    if (!word) {
      return {
        outcome: ReviewOutcome.SKIPPED,
        reason: SkipReason.WORD_NOT_AVAILABLE,
      };
    }

    const localDate = calendar.toLocalDate(reviewedAt);
    const review = {
      id,
      evidence,
      reviewedAt,
      receivedAt,
      localDate,
      timeZone: calendar.timeZone,
    };
    if (word.record(review) === RecordOutcome.ALREADY_STARTED) {
      return {
        outcome: ReviewOutcome.SKIPPED,
        reason: SkipReason.ALREADY_STARTED,
      };
    }
    if (word.earnsActivity(review)) {
      studied.push({ wordId, studiedAt: reviewedAt, localDate });
    }
    return { outcome: ReviewOutcome.APPLIED, reason: null };
  }

  private toResult(
    { id, wordId }: ReviewInput,
    outcomes: Map<string, Outcome>,
    word: WordMemory | undefined,
    time: StudyTime,
  ): ReviewResultDto {
    const outcome = outcomes.get(id);
    if (!outcome) throw new Error(`Review ${id} was not handled.`);
    return {
      id,
      wordId,
      ...outcome,
      memory: word ? toWordMemory(this.scheduler, word.state, time) : null,
      nextIntervals: word ? word.getNextIntervals(time.now) : null,
    };
  }
}

function correctTime(
  reviewedAt: Date,
  sentAt: Date,
  receivedAt: Date,
  { accountCreatedAt }: LearnerCalendar,
): Date {
  const time = reviewedAt.getTime() + receivedAt.getTime() - sentAt.getTime();
  return new Date(
    Math.max(Math.min(time, receivedAt.getTime()), accountCreatedAt.getTime()),
  );
}
