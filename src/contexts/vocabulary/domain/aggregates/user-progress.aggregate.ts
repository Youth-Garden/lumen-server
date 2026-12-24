import { AggregateRoot } from '@nestjs/cqrs';
import { randomUUID } from 'crypto';
import {
  LEVEL_PROMOTION_RULES,
  SRS_CONFIG,
} from '../constants/user-progress.constants';

export interface ReviewOutcome {
  isCorrect: boolean;
  isFastTrackKnown?: boolean;
  isFastTrackTempMemory?: boolean;
  isResetToUnlearned?: boolean;
}

export class UserProgress extends AggregateRoot {
  private constructor(
    private readonly _id: string,
    private readonly _userId: string,
    private readonly _flashcardId: string,
    private _masteryScore: number,
    private _level: number,
    private _learningStep: number,
    private _reviewCountAtCurrentLevel: number,
    private _intervalDays: number,
    private _lastReviewedAt: Date | null,
    private _nextReviewAt: Date | null,
  ) {
    super();
  }

  static create(userId: string, flashcardId: string): UserProgress {
    return new UserProgress(
      randomUUID(),
      userId,
      flashcardId,
      SRS_CONFIG.MIN_MASTERY_SCORE,
      0,
      0,
      0,
      0,
      null,
      null,
    );
  }

  static restore(
    id: string,
    userId: string,
    flashcardId: string,
    masteryScore: number,
    level: number,
    learningStep: number,
    reviewCountAtCurrentLevel: number,
    intervalDays: number,
    lastReviewedAt: Date | null,
    nextReviewAt: Date | null,
  ): UserProgress {
    return new UserProgress(
      id,
      userId,
      flashcardId,
      masteryScore,
      level,
      learningStep,
      reviewCountAtCurrentLevel,
      intervalDays,
      lastReviewedAt,
      nextReviewAt,
    );
  }

  get id(): string {
    return this._id;
  }
  get userId(): string {
    return this._userId;
  }
  get flashcardId(): string {
    return this._flashcardId;
  }
  get masteryScore(): number {
    return this._masteryScore;
  }
  get level(): number {
    return this._level;
  }
  get learningStep(): number {
    return this._learningStep;
  }
  get reviewCountAtCurrentLevel(): number {
    return this._reviewCountAtCurrentLevel;
  }
  get intervalDays(): number {
    return this._intervalDays;
  }
  get lastReviewedAt(): Date | null {
    return this._lastReviewedAt;
  }
  get nextReviewAt(): Date | null {
    return this._nextReviewAt;
  }

  private addHours(date: Date, hours: number): Date {
    return new Date(date.getTime() + hours * 60 * 60 * 1000);
  }

  private addDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
  }

  private isDueAt(date: Date): boolean {
    return this._nextReviewAt !== null && this._nextReviewAt <= date;
  }

  applyReview(outcome: ReviewOutcome): void {
    const { isCorrect, isFastTrackKnown, isFastTrackTempMemory } = outcome;
    if (outcome.isResetToUnlearned) {
      this.resetToUnlearned();
    } else if (isCorrect || isFastTrackKnown || isFastTrackTempMemory) {
      this.reviewCorrect(isFastTrackKnown, isFastTrackTempMemory);
    } else {
      this.reviewWrong();
    }
  }

  reviewCorrect(isFastTrackKnown = false, isFastTrackTempMemory = false): void {
    const now = new Date();
    const isDue = this.isDueAt(now);
    this._lastReviewedAt = now;

    if (isFastTrackKnown) {
      this.applyFastTrack(now, SRS_CONFIG.FAST_TRACK.KNOWN);
      return;
    }

    if (isFastTrackTempMemory) {
      this.applyFastTrack(now, SRS_CONFIG.FAST_TRACK.TEMP_MEMORY);
      return;
    }

    if (this._level === 0) {
      this.progressLearningStep(now, isDue);
    } else if (isDue) {
      this.progressReview(now);
    }
  }

  reviewWrong(): void {
    const now = new Date();
    this._lastReviewedAt = now;

    this._masteryScore = Math.max(
      SRS_CONFIG.MIN_MASTERY_SCORE,
      this._masteryScore - SRS_CONFIG.WRONG_ANSWER_SCORE_PENALTY,
    );
    this._level = Math.floor(this._masteryScore / SRS_CONFIG.SCORE_PER_LEVEL);

    this._reviewCountAtCurrentLevel = 0;
    this.scheduleFirstInterval(now);
  }

  resetToUnlearned(): void {
    this._lastReviewedAt = new Date();
    this._level = 0;
    this._learningStep = 0;
    this._masteryScore = 0;
    this._reviewCountAtCurrentLevel = 0;
    this._intervalDays = 0;
    this._nextReviewAt = null;
  }

  private applyFastTrack(
    now: Date,
    target: {
      readonly level: number;
      readonly masteryScore: number;
      readonly intervalDays: number;
    },
  ): void {
    this._level = target.level;
    this._masteryScore = target.masteryScore;
    this._reviewCountAtCurrentLevel = 0;
    this.scheduleInDays(now, target.intervalDays);
  }

  private progressLearningStep(now: Date, isDue: boolean): void {
    this._learningStep += 1;
    const scorePerStep =
      SRS_CONFIG.LEVEL_0_MAX_MASTERY_SCORE /
      SRS_CONFIG.LEARNING_STEPS_TO_GRADUATE;
    this._masteryScore = Math.min(
      SRS_CONFIG.LEVEL_0_MAX_MASTERY_SCORE,
      this._learningStep * scorePerStep,
    );

    if (this._learningStep >= SRS_CONFIG.LEARNING_STEPS_TO_GRADUATE) {
      this._level = 1;
      this._masteryScore = SRS_CONFIG.LEVEL_0_MAX_MASTERY_SCORE;
      this._reviewCountAtCurrentLevel = 0;
      this.scheduleFirstInterval(now);
    } else if (isDue) {
      this._nextReviewAt = null;
    }
  }

  private progressReview(now: Date): void {
    if (this._level === SRS_CONFIG.MAX_LEVEL) {
      this.scheduleInDays(
        now,
        Math.min(
          SRS_CONFIG.MAX_INTERVAL_DAYS,
          this._intervalDays * SRS_CONFIG.LEVEL_5_INTERVAL_MULTIPLIER,
        ),
      );
      return;
    }

    const rule = LEVEL_PROMOTION_RULES[this._level];
    this._reviewCountAtCurrentLevel += 1;

    if (this._reviewCountAtCurrentLevel >= rule.requiredReviews) {
      this._level = rule.nextLevel;
      this._masteryScore = rule.nextMasteryScore;
      this._reviewCountAtCurrentLevel = 0;
      this.scheduleInDays(now, rule.nextIntervalDays);
    } else if (this._level === 1) {
      this.scheduleFirstInterval(now);
    } else {
      this.scheduleInDays(
        now,
        LEVEL_PROMOTION_RULES[this._level - 1].nextIntervalDays,
      );
    }
  }

  private scheduleFirstInterval(now: Date): void {
    this._intervalDays = SRS_CONFIG.DEFAULT_HOURLY_INTERVAL_DAYS;
    this._nextReviewAt = this.addHours(
      now,
      SRS_CONFIG.DEFAULT_REVIEW_INTERVAL_HOURS,
    );
  }

  private scheduleInDays(now: Date, days: number): void {
    this._intervalDays = days;
    this._nextReviewAt = this.addDays(now, days);
  }
}
