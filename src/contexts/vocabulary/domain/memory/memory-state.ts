export enum MemoryStage {
  NEW = 'NEW',
  LEARNING = 'LEARNING',
  REVIEW = 'REVIEW',
  RELEARNING = 'RELEARNING',
}

export enum MemoryRating {
  AGAIN = 1,
  HARD = 2,
  GOOD = 3,
  EASY = 4,
}

export interface MemoryState {
  stage: MemoryStage;
  stability: number;
  stabilityFast: number;
  difficulty: number;
  intervalDays: number;
  dueAt: Date | null;
  lastReviewedAt: Date | null;
  learningStep: number;
  reps: number;
  lapses: number;
  level: number;
}

/** The moment of a request, and when the day of the learner ends. */
export interface StudyTime {
  now: Date;
  endOfDay: Date;
}

export interface NextIntervals {
  again: number;
  hard: number;
  good: number;
  easy: number;
}

export const NEW_MEMORY_STATE: Readonly<MemoryState> = {
  stage: MemoryStage.NEW,
  stability: 0,
  stabilityFast: 0,
  difficulty: 0,
  intervalDays: 0,
  dueAt: null,
  lastReviewedAt: null,
  learningStep: 0,
  reps: 0,
  lapses: 0,
  level: 0,
};

const LEVEL_MIN_DAYS = [
  [5, 30],
  [4, 7],
  [3, 3],
  [2, 1],
] as const;

export function toMemoryLevel(
  stage: MemoryStage,
  intervalDays: number,
): number {
  if (stage === MemoryStage.NEW || stage === MemoryStage.LEARNING) return 0;
  if (stage === MemoryStage.RELEARNING) return 1;
  const match = LEVEL_MIN_DAYS.find(([, minDays]) => intervalDays >= minDays);
  return match ? match[0] : 1;
}

export function isMemoryDue(
  { dueAt, intervalDays }: Pick<MemoryState, 'dueAt' | 'intervalDays'>,
  { now, endOfDay }: StudyTime,
): boolean {
  if (dueAt === null) return false;
  return intervalDays < 1 ? dueAt <= now : dueAt < endOfDay;
}
