import { MemoryScheduler } from './memory-scheduler';
import { MemoryRating, MemoryState, NEW_MEMORY_STATE } from './memory-state';

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const SCORE_PER_LEVEL = 20;
const MAX_INTERVAL_DAYS = 180;
const LEARNED_STEP = 6;
const LONG_INTERVAL_DAYS = 90;
const GOOD_RATINGS_BY_LEVEL = [0, 1, 1, 3, 3, 5];
const GOOD_RATINGS_FOR_LONG_INTERVAL = 6;

export interface LegacyProgress {
  level: number;
  masteryScore: number;
  learningStep: number;
  reviewCountAtCurrentLevel: number;
  intervalDays: number;
  nextReviewAt: Date | null;
  lastReviewedAt: Date | null;
}

export function isStarted(progress: LegacyProgress): boolean {
  return (
    progress.level > 0 ||
    progress.learningStep > 0 ||
    progress.nextReviewAt !== null
  );
}

export function pickBestProgress<T extends LegacyProgress>(rows: T[]): T {
  return rows.reduce((best, row) => {
    if (row.level !== best.level) return row.level > best.level ? row : best;
    const rowDue = row.nextReviewAt?.getTime() ?? 0;
    const bestDue = best.nextReviewAt?.getTime() ?? 0;
    return rowDue > bestDue ? row : best;
  });
}

export function toMemoryState(
  scheduler: MemoryScheduler,
  progress: LegacyProgress,
  now: Date,
): MemoryState {
  const template = replayGoodRatings(
    scheduler,
    countGoodRatings(progress),
    now,
  );
  const isLearning = progress.level === 0;
  const intervalDays = isLearning
    ? template.intervalDays
    : progress.intervalDays;
  const dueAt = isLearning ? now : (progress.nextReviewAt ?? now);
  return {
    ...template,
    intervalDays,
    dueAt,
    lastReviewedAt: new Date(dueAt.getTime() - intervalDays * DAY_IN_MS),
    level: progress.level,
  };
}

export function toLegacyProgress(state: MemoryState): LegacyProgress {
  return {
    level: state.level,
    masteryScore: state.level * SCORE_PER_LEVEL,
    learningStep: state.level > 0 ? LEARNED_STEP : 0,
    reviewCountAtCurrentLevel: 0,
    intervalDays: Math.min(state.intervalDays, MAX_INTERVAL_DAYS),
    nextReviewAt: state.dueAt,
    lastReviewedAt: state.lastReviewedAt,
  };
}

function countGoodRatings({ level, intervalDays }: LegacyProgress): number {
  return level === 5 && intervalDays >= LONG_INTERVAL_DAYS
    ? GOOD_RATINGS_FOR_LONG_INTERVAL
    : GOOD_RATINGS_BY_LEVEL[level];
}

function replayGoodRatings(
  scheduler: MemoryScheduler,
  count: number,
  start: Date,
): MemoryState {
  const cardId = 'legacy';
  let now = start;
  let state = scheduler.review(
    cardId,
    NEW_MEMORY_STATE,
    MemoryRating.AGAIN,
    now,
  );
  for (let i = 0; i < count; i++) {
    now = state.dueAt ?? now;
    state = scheduler.review(cardId, state, MemoryRating.GOOD, now);
  }
  return state;
}
