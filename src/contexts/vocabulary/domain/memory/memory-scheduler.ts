import { DefaultScheduler, State } from 'ts-fsrs';
import { MEMORY_SCHEDULER_CONFIG } from './memory-scheduler.config';
import {
  MemoryRating,
  MemoryStage,
  MemoryState,
  NextIntervals,
  toMemoryLevel,
} from './memory-state';

const SECONDS_PER_DAY = 24 * 60 * 60;

const LIBRARY_STATES = {
  [MemoryStage.NEW]: State.New,
  [MemoryStage.LEARNING]: State.Learning,
  [MemoryStage.REVIEW]: State.Review,
  [MemoryStage.RELEARNING]: State.Relearning,
} as const;

const SCHEDULE_STATUSES = {
  [MemoryStage.NEW]: 'new',
  [MemoryStage.LEARNING]: 'learning',
  [MemoryStage.REVIEW]: 'review',
  [MemoryStage.RELEARNING]: 'learning',
} as const;

const STAGES = {
  [State.New]: MemoryStage.NEW,
  [State.Learning]: MemoryStage.LEARNING,
  [State.Review]: MemoryStage.REVIEW,
  [State.Relearning]: MemoryStage.RELEARNING,
} as const;

type Card = ReturnType<DefaultScheduler['newCard']>;

export function toMemoryCardId(userId: string, wordId: string): string {
  return `${userId}:${wordId}`;
}

export class MemoryScheduler {
  private constructor(private readonly library: DefaultScheduler) {}

  static async create(
    options: { enableFuzz: boolean } = MEMORY_SCHEDULER_CONFIG.settings,
  ): Promise<MemoryScheduler> {
    return new MemoryScheduler(
      await DefaultScheduler({
        ...MEMORY_SCHEDULER_CONFIG.settings,
        enableFuzz: options.enableFuzz,
      }),
    );
  }

  review(
    cardId: string,
    state: MemoryState,
    rating: MemoryRating,
    reviewedAt: Date,
  ): MemoryState {
    const { card } = this.library.review({
      card: this.toCard(cardId, state, reviewedAt),
      grade: rating,
      now: reviewedAt,
    });
    return this.toState(card);
  }

  getNextIntervals(
    cardId: string,
    state: MemoryState,
    now: Date,
  ): NextIntervals {
    const toSeconds = (rating: MemoryRating) =>
      Math.round(
        this.review(cardId, state, rating, now).intervalDays * SECONDS_PER_DAY,
      );
    return {
      again: toSeconds(MemoryRating.AGAIN),
      hard: toSeconds(MemoryRating.HARD),
      good: toSeconds(MemoryRating.GOOD),
      easy: toSeconds(MemoryRating.EASY),
    };
  }

  getRecallChance(state: MemoryState, now: Date): number | null {
    if (state.level === 0 || state.lastReviewedAt === null) return null;
    return this.library.model.forgettingCurve(
      state,
      this.library.chrono.difference(state.lastReviewedAt, now),
    );
  }

  private toCard(cardId: string, state: MemoryState, now: Date): Card {
    const card = this.library.newCard({ now, cardId });
    if (state.stage === MemoryStage.NEW) return card;
    return {
      ...card,
      state: LIBRARY_STATES[state.stage],
      scheduleStatus: SCHEDULE_STATUSES[state.stage],
      stability: state.stability,
      stabilityFast: state.stabilityFast,
      difficulty: state.difficulty,
      scheduledDays: state.intervalDays,
      dueAt: state.dueAt ?? card.dueAt,
      lastReviewAt: state.lastReviewedAt,
      learningStep: state.learningStep,
      reps: state.reps,
      lapses: state.lapses,
    };
  }

  private toState(card: Card): MemoryState {
    const stage = STAGES[card.state];
    return {
      stage,
      stability: card.stability,
      stabilityFast: card.stabilityFast,
      difficulty: card.difficulty,
      intervalDays: card.scheduledDays,
      dueAt: card.dueAt,
      lastReviewedAt: card.lastReviewAt,
      learningStep: card.learningStep,
      reps: card.reps,
      lapses: card.lapses,
      level: toMemoryLevel(stage, card.scheduledDays),
    };
  }
}
