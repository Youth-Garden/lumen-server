import { randomUUID } from 'crypto';
import { AppException } from '../../../../../shared/domain/exceptions';
import { VocabEx } from '../../exceptions/vocabulary.exception';
import { MemoryScheduler, toMemoryCardId } from '../memory-scheduler';
import {
  MemoryRating,
  MemoryStage,
  MemoryState,
  NEW_MEMORY_STATE,
} from '../memory-state';
import {
  compareReviews,
  ExerciseResult,
  ExerciseType,
  IntroAnswer,
  NewReview,
  Review,
  ReviewEvidence,
  ReviewKind,
  ReviewStatus,
  toRating,
} from '../review';
import {
  ACTIVITY_WINDOW_MS,
  MemoryOrigin,
  RecordOutcome,
  UNDO_WINDOW_MS,
  WordMemory,
  WordMemorySnapshot,
} from '../word-memory';

const USER_ID = 'user';
const WORD_ID = 'word';
const CARD_ID = toMemoryCardId(USER_ID, WORD_ID);
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const START = new Date('2026-01-05T08:00:00.000Z');
const after = (ms: number) => new Date(START.getTime() + ms);

const intro = (answer: IntroAnswer): ReviewEvidence => ({
  kind: ReviewKind.INTRO,
  answer,
  answerMs: null,
});
const exercise = (
  result: ExerciseResult,
  hintsUsed: number,
): ReviewEvidence => ({
  kind: ReviewKind.EXERCISE,
  result,
  exercises: [ExerciseType.CHOICE_TERM, ExerciseType.TYPING],
  hintsUsed,
  answerMs: null,
});
const rate = (rating: MemoryRating): ReviewEvidence => ({
  kind: ReviewKind.SELF_RATING,
  rating,
  answerMs: null,
});
const review = (
  reviewedAt: Date,
  evidence = rate(MemoryRating.GOOD),
  change: Partial<NewReview> = {},
): NewReview => ({
  id: randomUUID(),
  evidence,
  reviewedAt,
  receivedAt: reviewedAt,
  localDate: reviewedAt.toISOString().slice(0, 10),
  timeZone: 'UTC',
  ...change,
});

describe('toRating', () => {
  const { NEW, LEARNING, REVIEW, RELEARNING } = MemoryStage;
  const { AGAIN, HARD, GOOD, EASY } = MemoryRating;
  const { PASSED, FAILED } = ExerciseResult;

  it.each([
    ['already known', intro(IntroAnswer.KNOWN), NEW, EASY],
    ['learn this word', intro(IntroAnswer.LEARN), NEW, AGAIN],
    ['passed', exercise(PASSED, 0), REVIEW, GOOD],
    ['passed with a hint', exercise(PASSED, 1), REVIEW, HARD],
    ['passed with a hint, learning', exercise(PASSED, 1), LEARNING, GOOD],
    ['passed with a hint, relearning', exercise(PASSED, 1), RELEARNING, GOOD],
    ['failed', exercise(FAILED, 0), REVIEW, AGAIN],
    ['rated again', rate(AGAIN), REVIEW, AGAIN],
    ['rated hard', rate(HARD), LEARNING, HARD],
    ['rated good', rate(GOOD), REVIEW, GOOD],
    ['rated easy', rate(EASY), REVIEW, EASY],
  ])('should grade "%s"', (_, evidence, stage, rating) => {
    expect(toRating(evidence, stage)).toBe(rating);
  });
});

describe('WordMemory', () => {
  let scheduler: MemoryScheduler;
  let legacy: WordMemorySnapshot;

  beforeAll(async () => {
    scheduler = await MemoryScheduler.create();
    const state = [
      MemoryRating.AGAIN,
      MemoryRating.GOOD,
      MemoryRating.GOOD,
    ].reduce<MemoryState>(
      (current, rating) =>
        scheduler.review(CARD_ID, current, rating, current.dueAt ?? START),
      NEW_MEMORY_STATE,
    );
    legacy = { state, resetAt: null, origin: MemoryOrigin.LEGACY };
  });

  const open = (
    snapshot: WordMemorySnapshot | null = null,
    reviews: Review[] = [],
  ) => new WordMemory(scheduler, USER_ID, WORD_ID, snapshot, reviews);
  const record = (word: WordMemory, reviews: NewReview[]) =>
    reviews.map((item) => word.record(item));

  it('should learn a word from the introduction and the exercises', () => {
    const word = open();

    record(word, [
      review(START, intro(IntroAnswer.LEARN)),
      review(after(5 * MINUTE), exercise(ExerciseResult.PASSED, 0)),
    ]);

    expect(word.changedReviews.map(({ rating }) => rating)).toEqual([
      MemoryRating.AGAIN,
      MemoryRating.GOOD,
    ]);
    expect(word.changedReviews[0].stateBefore).toBeNull();
    expect(word.state).toMatchObject({
      stage: MemoryStage.REVIEW,
      intervalDays: 1,
    });
  });

  it('should skip an introduction of a started word', () => {
    const word = open();
    record(word, [review(START)]);
    const { state } = word;

    expect(word.record(review(after(DAY), intro(IntroAnswer.KNOWN)))).toBe(
      RecordOutcome.ALREADY_STARTED,
    );
    expect(open(legacy).record(review(START, intro(IntroAnswer.LEARN)))).toBe(
      RecordOutcome.ALREADY_STARTED,
    );
    expect(word.state).toBe(state);
    expect(word.changedReviews).toHaveLength(1);
  });

  it('should record the same review id once', () => {
    const word = open();
    const item = review(START);

    expect(record(word, [item, item, item])).toEqual([
      RecordOutcome.APPLIED,
      RecordOutcome.DUPLICATE,
      RecordOutcome.DUPLICATE,
    ]);
    expect(word.state).toEqual(
      scheduler.review(CARD_ID, NEW_MEMORY_STATE, MemoryRating.GOOD, START),
    );
  });

  it('should reach the same state for 200 random arrival orders', () => {
    const hinted = exercise(ExerciseResult.PASSED, 2);
    const evidences = [
      intro(IntroAnswer.LEARN),
      hinted,
      hinted,
      rate(MemoryRating.EASY),
      exercise(ExerciseResult.FAILED, 0),
      hinted,
      intro(IntroAnswer.KNOWN),
      rate(MemoryRating.HARD),
      rate(MemoryRating.GOOD),
    ];
    const offsets = [0, 0.01, 2, 2, 9, 9.01, 9.02, 20, 21];

    for (const snapshot of [null, legacy]) {
      const start = snapshot?.state.dueAt ?? START;
      const reviews = evidences.map((evidence, index) =>
        review(new Date(start.getTime() + offsets[index] * DAY), evidence),
      );
      const expected = open(snapshot);
      record(expected, [...reviews].sort(compareReviews));

      for (let order = 0; order < 100; order++) {
        const shuffled = reviews
          .map((item) => ({ item, key: Math.random() }))
          .sort((a, b) => a.key - b.key)
          .map(({ item }) => item);
        const actual = open(snapshot);
        record(actual, shuffled);
        expect(actual.state).toEqual(expected.state);
      }
    }
  });

  it('should apply the smaller id first when the times are equal', () => {
    const [first, second] = [
      review(START, rate(MemoryRating.AGAIN), { id: 'a' }),
      review(START, rate(MemoryRating.EASY), { id: 'b' }),
    ];
    const ordered = open();
    const reversed = open();
    record(ordered, [first, second]);
    record(reversed, [second, first]);

    expect(reversed.state).toEqual(ordered.state);
    expect(() => reversed.undo('a', START)).toThrow(
      new AppException(VocabEx.ReviewNotUndoable),
    );
    reversed.undo('b', START);
    expect(reversed.state).toEqual(
      scheduler.review(CARD_ID, NEW_MEMORY_STATE, MemoryRating.AGAIN, START),
    );
  });

  it('should restore the state and origin before the undone review', () => {
    for (const snapshot of [null, legacy]) {
      const word = open(snapshot);
      const start = snapshot?.state.dueAt ?? START;
      const item = review(start);
      word.record(item);
      expect(word.snapshot?.origin).toBe(MemoryOrigin.REVIEW);

      word.undo(item.id, start);
      word.undo(item.id, start);

      expect(word.snapshot).toEqual(snapshot);
      expect(word.changedReviews[0].status).toBe(ReviewStatus.UNDONE);
    }
  });

  it('should replay a late review after an undo', () => {
    const [first, late, undone] = [START, after(DAY), after(2 * DAY)].map(
      (time) => review(time),
    );
    const word = open();
    const expected = open();
    record(word, [first, undone]);
    word.undo(undone.id, undone.receivedAt);
    word.record(late);
    record(expected, [first, late]);

    expect(word.state).toEqual(expected.state);
  });

  it('should limit undo to 24 hours after the review arrived', () => {
    const arrived = after(3 * DAY);
    const item = review(START, undefined, { receivedAt: arrived });
    const word = open();
    word.record(item);

    expect(() =>
      word.undo(item.id, new Date(arrived.getTime() + UNDO_WINDOW_MS + 1)),
    ).toThrow(new AppException(VocabEx.ReviewNotUndoable));
    expect(() => word.undo('other', arrived)).toThrow(
      new AppException(VocabEx.ReviewNotFound),
    );
    word.undo(item.id, new Date(arrived.getTime() + UNDO_WINDOW_MS));
    expect(word.state).toEqual(NEW_MEMORY_STATE);
    expect(word.snapshot).toBeNull();
  });

  it('should log a review at or before the converted one without applying it', () => {
    const { lastReviewedAt } = legacy.state;
    if (!lastReviewedAt) throw new Error('The converted word has no review.');
    const word = open(legacy);

    expect(word.record(review(lastReviewedAt))).toBe(RecordOutcome.APPLIED);
    expect(word.snapshot).toEqual(legacy);
    expect(word.changedReviews).toHaveLength(1);

    const next = legacy.state.dueAt ?? START;
    word.record(review(next));
    expect(word.state).toEqual(
      scheduler.review(CARD_ID, legacy.state, MemoryRating.GOOD, next),
    );
  });

  it('should start again after a reset and ignore reviews from before it', () => {
    const word = open();
    const old = review(START);
    word.record(old);
    word.reset(after(DAY));

    expect(word.state).toEqual(NEW_MEMORY_STATE);
    expect(word.snapshot?.resetAt).toEqual(after(DAY));
    expect(word.record(review(after(DAY)))).toBe(RecordOutcome.APPLIED);
    expect(word.state).toEqual(NEW_MEMORY_STATE);
    expect(word.changedReviews.map(({ status }) => status)).toEqual([
      ReviewStatus.RESET,
      ReviewStatus.RESET,
    ]);
    expect(() => word.undo(old.id, after(DAY))).toThrow(
      new AppException(VocabEx.ReviewNotUndoable),
    );

    const restarted = review(after(2 * DAY), intro(IntroAnswer.KNOWN));
    expect(word.record(restarted)).toBe(RecordOutcome.APPLIED);
    expect(word.state.level).toBeGreaterThan(0);
  });

  it('should leave a new word alone when it is reset', () => {
    const word = open();
    word.reset(START);

    expect(word.isChanged).toBe(false);
    expect(word.snapshot).toBeNull();
  });

  it('should earn activity once per word and day, also after an undo', () => {
    const word = open();
    const earn = (item: NewReview) => {
      word.record(item);
      return word.earnsActivity(item);
    };
    const first = review(START);

    expect(earn(first)).toBe(true);
    expect(earn(review(after(MINUTE)))).toBe(false);
    expect(earn(review(after(DAY)))).toBe(true);

    const undone = open();
    undone.record(first);
    undone.undo(first.id, START);
    const again = review(after(MINUTE));
    undone.record(again);
    expect(undone.earnsActivity(again)).toBe(false);
  });

  it('should earn activity only within 72 hours', () => {
    const arrive = (delay: number) =>
      review(START, undefined, { receivedAt: after(delay) });
    const word = open();
    const late = arrive(ACTIVITY_WINDOW_MS + 1);
    const inTime = arrive(ACTIVITY_WINDOW_MS);
    record(word, [late, inTime]);

    expect(word.earnsActivity(late)).toBe(false);
    expect(word.earnsActivity(inTime)).toBe(true);
  });
});
