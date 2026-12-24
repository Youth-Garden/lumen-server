import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../exceptions/vocabulary.exception';
import { MemoryScheduler, toMemoryCardId } from './memory-scheduler';
import {
  MemoryStage,
  MemoryState,
  NEW_MEMORY_STATE,
  NextIntervals,
} from './memory-state';
import {
  compareReviews,
  NewReview,
  Review,
  ReviewKind,
  ReviewStatus,
  toRating,
} from './review';

const HOUR_MS = 60 * 60 * 1000;
export const UNDO_WINDOW_MS = 24 * HOUR_MS;
export const ACTIVITY_WINDOW_MS = 72 * HOUR_MS;

export enum MemoryOrigin {
  REVIEW = 'REVIEW',
  LEGACY = 'LEGACY',
}

export enum RecordOutcome {
  APPLIED = 'APPLIED',
  DUPLICATE = 'DUPLICATE',
  ALREADY_STARTED = 'ALREADY_STARTED',
}

export interface WordMemorySnapshot {
  state: MemoryState;
  resetAt: Date | null;
  origin: MemoryOrigin;
}

const countsAsActivity = ({ reviewedAt, receivedAt }: NewReview): boolean =>
  receivedAt.getTime() - reviewedAt.getTime() <= ACTIVITY_WINDOW_MS;

/** The memory of one word for one learner, with the reviews that led to it. */
export class WordMemory {
  private readonly cardId: string;
  private readonly changedIds = new Set<string>();
  private _isChanged = false;
  private _state: MemoryState;
  private _resetAt: Date | null;
  private _origin: MemoryOrigin;

  constructor(
    private readonly scheduler: MemoryScheduler,
    userId: string,
    readonly wordId: string,
    snapshot: WordMemorySnapshot | null,
    private readonly reviews: Review[],
  ) {
    this.cardId = toMemoryCardId(userId, wordId);
    this._state = snapshot?.state ?? NEW_MEMORY_STATE;
    this._resetAt = snapshot?.resetAt ?? null;
    this._origin = snapshot?.origin ?? MemoryOrigin.REVIEW;
  }

  get state(): MemoryState {
    return this._state;
  }

  get isChanged(): boolean {
    return this._isChanged;
  }

  /** Null when nothing about the word needs to be stored. */
  get snapshot(): WordMemorySnapshot | null {
    if (this._state.stage === MemoryStage.NEW && !this._resetAt) return null;
    return {
      state: this._state,
      resetAt: this._resetAt,
      origin: this._origin,
    };
  }

  get changedReviews(): Review[] {
    return this.reviews.filter(({ id }) => this.changedIds.has(id));
  }

  getNextIntervals(now: Date): NextIntervals {
    return this.scheduler.getNextIntervals(this.cardId, this._state, now);
  }

  /** True when the learner has not yet earned activity for this word that day. */
  earnsActivity(review: NewReview): boolean {
    return (
      countsAsActivity(review) &&
      !this.reviews.some(
        (item) =>
          item.id !== review.id &&
          item.localDate === review.localDate &&
          countsAsActivity(item),
      )
    );
  }

  record(review: NewReview): RecordOutcome {
    if (this.reviews.some(({ id }) => id === review.id)) {
      return RecordOutcome.DUPLICATE;
    }
    if (this._resetAt && review.reviewedAt <= this._resetAt) {
      this.add({
        ...review,
        rating: toRating(review.evidence, this._state.stage),
        stateBefore: this._state,
        stateAfter: this._state,
        status: ReviewStatus.RESET,
      });
      return RecordOutcome.APPLIED;
    }

    const active = this.getActiveReviews();
    const later = active.filter((item) => compareReviews(item, review) > 0);
    const before =
      later.length > 0
        ? (later[0].stateBefore ?? NEW_MEMORY_STATE)
        : this._state;
    if (
      review.evidence.kind === ReviewKind.INTRO &&
      before.stage !== MemoryStage.NEW
    ) {
      return RecordOutcome.ALREADY_STARTED;
    }

    const base =
      active.length > 0
        ? (active[0].stateBefore ?? NEW_MEMORY_STATE)
        : this._state;
    const added: Review = {
      ...review,
      ...this.apply(review, before, base),
      status: ReviewStatus.ACTIVE,
    };
    this.add(added);
    let state = added.stateAfter;
    for (const item of later) {
      Object.assign(item, this.apply(item, state, base));
      this.changedIds.add(item.id);
      state = item.stateAfter;
    }
    this.setState(state, base);
    return RecordOutcome.APPLIED;
  }

  undo(reviewId: string, now: Date): void {
    const review = this.reviews.find(({ id }) => id === reviewId);
    if (!review) throw new AppException(VocabEx.ReviewNotFound);
    if (review.status === ReviewStatus.UNDONE) return;

    const active = this.getActiveReviews();
    if (
      active.at(-1) !== review ||
      now.getTime() - review.receivedAt.getTime() > UNDO_WINDOW_MS
    ) {
      throw new AppException(VocabEx.ReviewNotUndoable);
    }

    review.status = ReviewStatus.UNDONE;
    this.changedIds.add(review.id);
    this.setState(
      review.stateBefore ?? NEW_MEMORY_STATE,
      active[0].stateBefore ?? NEW_MEMORY_STATE,
    );
  }

  reset(now: Date): void {
    if (this._state.stage === MemoryStage.NEW) return;
    for (const review of this.getActiveReviews()) {
      review.status = ReviewStatus.RESET;
      this.changedIds.add(review.id);
    }
    this._state = NEW_MEMORY_STATE;
    this._resetAt = now;
    this._origin = MemoryOrigin.REVIEW;
    this._isChanged = true;
  }

  private getActiveReviews(): Review[] {
    return this.reviews
      .filter(({ status }) => status === ReviewStatus.ACTIVE)
      .sort(compareReviews);
  }

  private add(review: Review): void {
    this.reviews.push(review);
    this.changedIds.add(review.id);
  }

  private apply(
    { evidence, reviewedAt }: NewReview,
    state: MemoryState,
    base: MemoryState,
  ): Pick<Review, 'rating' | 'stateBefore' | 'stateAfter'> {
    const rating = toRating(evidence, state.stage);
    const isIgnored =
      (base.lastReviewedAt !== null && reviewedAt <= base.lastReviewedAt) ||
      (evidence.kind === ReviewKind.INTRO && state.stage !== MemoryStage.NEW);
    return {
      rating,
      stateBefore: state.stage === MemoryStage.NEW ? null : state,
      stateAfter: isIgnored
        ? state
        : this.scheduler.review(this.cardId, state, rating, reviewedAt),
    };
  }

  private setState(state: MemoryState, base: MemoryState): void {
    this._state = state;
    this._origin =
      base.stage !== MemoryStage.NEW && state.reps === base.reps
        ? MemoryOrigin.LEGACY
        : MemoryOrigin.REVIEW;
    this._isChanged = true;
  }
}
