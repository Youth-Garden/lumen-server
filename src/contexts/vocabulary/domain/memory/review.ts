import { MemoryRating, MemoryStage, MemoryState } from './memory-state';

export enum ReviewKind {
  INTRO = 'INTRO',
  EXERCISE = 'EXERCISE',
  SELF_RATING = 'SELF_RATING',
}

export enum ReviewStatus {
  ACTIVE = 'ACTIVE',
  UNDONE = 'UNDONE',
  RESET = 'RESET',
}

export enum IntroAnswer {
  KNOWN = 'KNOWN',
  LEARN = 'LEARN',
}

export enum ExerciseResult {
  PASSED = 'PASSED',
  FAILED = 'FAILED',
}

export enum ExerciseType {
  CHOICE_TERM = 'CHOICE_TERM',
  CHOICE_MEANING = 'CHOICE_MEANING',
  TYPING = 'TYPING',
}

export type ReviewEvidence = { answerMs: number | null } & (
  | { kind: ReviewKind.INTRO; answer: IntroAnswer }
  | {
      kind: ReviewKind.EXERCISE;
      result: ExerciseResult;
      exercises: ExerciseType[];
      hintsUsed: number;
    }
  | { kind: ReviewKind.SELF_RATING; rating: MemoryRating }
);

export interface NewReview {
  id: string;
  evidence: ReviewEvidence;
  reviewedAt: Date;
  receivedAt: Date;
  localDate: string;
  timeZone: string;
}

export interface Review extends NewReview {
  rating: MemoryRating;
  /** Null when this review started the word. */
  stateBefore: MemoryState | null;
  stateAfter: MemoryState;
  status: ReviewStatus;
}

export function toRating(
  evidence: ReviewEvidence,
  stage: MemoryStage,
): MemoryRating {
  switch (evidence.kind) {
    case ReviewKind.INTRO:
      return evidence.answer === IntroAnswer.KNOWN
        ? MemoryRating.EASY
        : MemoryRating.AGAIN;
    case ReviewKind.EXERCISE:
      if (evidence.result === ExerciseResult.FAILED) return MemoryRating.AGAIN;
      return evidence.hintsUsed > 0 && stage === MemoryStage.REVIEW
        ? MemoryRating.HARD
        : MemoryRating.GOOD;
    case ReviewKind.SELF_RATING:
      return evidence.rating;
  }
}

export function compareReviews(
  a: Pick<Review, 'id' | 'reviewedAt'>,
  b: Pick<Review, 'id' | 'reviewedAt'>,
): number {
  const difference = a.reviewedAt.getTime() - b.reviewedAt.getTime();
  if (difference !== 0) return difference;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}
