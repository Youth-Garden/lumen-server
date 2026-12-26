import { EventBus } from '@nestjs/cqrs';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import type {
  StudiedWord,
  WordsStudiedEvent,
} from '../../src/shared/domain/events/words-studied.event';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../../src/contexts/vocabulary/application/ports/learner-calendar';
import {
  RecordReviewsCommand,
  type ReviewInput,
} from '../../src/contexts/vocabulary/application/commands/record-reviews.command';
import { RecordReviewsHandler } from '../../src/contexts/vocabulary/application/commands/record-reviews.handler';
import { ResetWordCommand } from '../../src/contexts/vocabulary/application/commands/reset-word.command';
import { ResetWordHandler } from '../../src/contexts/vocabulary/application/commands/reset-word.handler';
import { UndoReviewCommand } from '../../src/contexts/vocabulary/application/commands/undo-review.command';
import { UndoReviewHandler } from '../../src/contexts/vocabulary/application/commands/undo-review.handler';
import { ReviewOutcome } from '../../src/contexts/vocabulary/application/responses/study-review.response.dto';
import {
  MemoryScheduler,
  toMemoryCardId,
} from '../../src/contexts/vocabulary/domain/memory/memory-scheduler';
import {
  MemoryRating,
  type MemoryState,
  NEW_MEMORY_STATE,
} from '../../src/contexts/vocabulary/domain/memory/memory-state';
import {
  compareReviews,
  ExerciseResult,
  ExerciseType,
  IntroAnswer,
  type ReviewEvidence,
  ReviewKind,
  ReviewStatus,
} from '../../src/contexts/vocabulary/domain/memory/review';
import { WORD_MEMORY_REPOSITORY } from '../../src/contexts/vocabulary/domain/repositories/word-memory.repository.interface';
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { MemoryStateEntity } from '../../src/contexts/vocabulary/infrastructure/entities/memory-state.entity';
import { ReviewLogEntity } from '../../src/contexts/vocabulary/infrastructure/entities/review-log.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { WordMemoryRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/word-memory.repository';
import { createTestDatabase, TestDatabase } from './support/test-database';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const rate = (rating: MemoryRating): ReviewEvidence => ({
  kind: ReviewKind.SELF_RATING,
  rating,
  answerMs: null,
});
const learn: ReviewEvidence = {
  kind: ReviewKind.INTRO,
  answer: IntroAnswer.LEARN,
  answerMs: null,
};
const passed: ReviewEvidence = {
  kind: ReviewKind.EXERCISE,
  result: ExerciseResult.PASSED,
  exercises: [ExerciseType.TYPING],
  hintsUsed: 0,
  answerMs: null,
};

describe('Study reviews on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;
  let scheduler: MemoryScheduler;
  let recordHandler: RecordReviewsHandler;
  let undoHandler: UndoReviewHandler;
  let resetHandler: ResetWordHandler;
  let folderId: string;
  let userId: string;
  let accountCreatedAt: Date;
  let studied: StudiedWord[];

  const addUser = async (id = randomUUID()): Promise<string> => {
    await dataSource.query(
      'INSERT INTO iam_users (id, email) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
      [id, `${id}@example.com`],
    );
    return id;
  };

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
      entities: ['src/contexts/*/infrastructure/entities/*.entity.ts'],
    }).initialize();
    scheduler = await MemoryScheduler.create();
    const calendars: ILearnerCalendars = {
      findByUserId: () =>
        Promise.resolve({
          timeZone: 'UTC',
          accountCreatedAt,
          toLocalDate: (time) => time.toISOString().slice(0, 10),
          getStudyTime: (now) => ({
            now,
            endOfDay: new Date((Math.floor(now.getTime() / DAY) + 1) * DAY),
          }),
        }),
    };
    const module = await Test.createTestingModule({
      providers: [
        RecordReviewsHandler,
        UndoReviewHandler,
        ResetWordHandler,
        { provide: MemoryScheduler, useValue: scheduler },
        {
          provide: WORD_MEMORY_REPOSITORY,
          useValue: new WordMemoryRepository(dataSource, scheduler),
        },
        { provide: LEARNER_CALENDARS, useValue: calendars },
        {
          provide: EventBus,
          useValue: {
            publish: ({ words }: WordsStudiedEvent) => studied.push(...words),
          },
        },
      ],
    }).compile();
    recordHandler = module.get(RecordReviewsHandler);
    undoHandler = module.get(UndoReviewHandler);
    resetHandler = module.get(ResetWordHandler);
    const folder = await dataSource.getRepository(FolderEntity).save({
      name: { en: 'System' },
      isSystem: true,
      authorId: await addUser(),
    });
    folderId = folder.id;
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  beforeEach(async () => {
    userId = await addUser();
    accountCreatedAt = new Date(0);
    studied = [];
  });

  const addWord = async (folder = folderId): Promise<string> => {
    const { id } = await dataSource
      .getRepository(WordEntity)
      .save({ term: randomUUID() });
    await dataSource
      .getRepository(FlashcardEntity)
      .save({ folderId: folder, wordId: id });
    return id;
  };
  const ago = (ms: number) => new Date(Date.now() - ms);
  const review = (
    wordId: string,
    reviewedAt: Date,
    evidence = rate(MemoryRating.GOOD),
  ): ReviewInput => ({ id: randomUUID(), wordId, reviewedAt, evidence });
  const send = async (reviews: ReviewInput[], sentAt = new Date()) =>
    (
      await recordHandler.execute(
        new RecordReviewsCommand(userId, sentAt, reviews),
      )
    ).results;
  const undo = (id: string, learner = userId) =>
    undoHandler.execute(new UndoReviewCommand(learner, id));
  const readState = (wordId: string) =>
    dataSource.getRepository(MemoryStateEntity).findOneBy({ userId, wordId });
  const readLogs = (wordId: string) =>
    dataSource.getRepository(ReviewLogEntity).find({
      where: { userId, wordId },
      order: { reviewedAt: 'ASC', id: 'ASC' },
    });
  const age = (id: string, receivedAt: Date) =>
    dataSource
      .getRepository(ReviewLogEntity)
      .update({ userId, id }, { receivedAt });
  const replay = (wordId: string, ratings: Array<[MemoryRating, Date]>) =>
    ratings.reduce<MemoryState>(
      (state, [rating, time]) =>
        scheduler.review(toMemoryCardId(userId, wordId), state, rating, time),
      NEW_MEMORY_STATE,
    );

  it('should learn a word from the introduction and an exercise', async () => {
    const wordId = await addWord();

    const results = await send([
      review(wordId, ago(60_000), learn),
      review(wordId, ago(0), passed),
    ]);

    expect(results.map(({ outcome }) => outcome)).toEqual([
      'APPLIED',
      'APPLIED',
    ]);
    expect(results[1].memory).toMatchObject({
      stage: 'REVIEW',
      level: 2,
      intervalDays: 1,
      isDue: false,
      recallPercent: 100,
    });
    expect(results[1].nextIntervals?.easy).toBeGreaterThan(DAY / 1000);
    const logs = await readLogs(wordId);
    expect(logs.map(({ rating }) => rating)).toEqual([
      MemoryRating.AGAIN,
      MemoryRating.GOOD,
    ]);
    expect(logs[0].stateBefore).toBeNull();
    expect(logs[1].evidence).toEqual(passed);
    expect(await readState(wordId)).toMatchObject(logs[1].stateAfter);
    expect(studied).toHaveLength(1);

    const [skipped] = await send([review(wordId, ago(0), learn)]);
    expect(skipped).toMatchObject({
      outcome: 'SKIPPED',
      reason: 'ALREADY_STARTED',
      memory: { level: 2 },
    });
    expect(await readLogs(wordId)).toHaveLength(2);
  });

  it('should count a review once when it is sent 5 times at the same moment', async () => {
    const wordId = await addWord();
    const item = review(wordId, ago(1000));

    const results = await Promise.all(
      Array.from({ length: 5 }, () => send([item])),
    );
    const [again] = await send([item]);

    const outcomes = results.map(([{ outcome }]) => outcome);
    expect(
      outcomes.filter((outcome) => outcome === ReviewOutcome.APPLIED),
    ).toHaveLength(1);
    expect(again.outcome).toBe('DUPLICATE');
    expect(again.memory).not.toBeNull();
    const [log, ...others] = await readLogs(wordId);
    expect(others).toHaveLength(0);
    expect(await readState(wordId)).toMatchObject(
      replay(wordId, [[MemoryRating.GOOD, log.reviewedAt]]),
    );
    expect(studied).toHaveLength(1);
  });

  it('should apply parallel reviews of one word in the order they happened', async () => {
    const wordId = await addWord();
    const reviews = [
      MemoryRating.AGAIN,
      MemoryRating.GOOD,
      MemoryRating.EASY,
      MemoryRating.AGAIN,
      MemoryRating.HARD,
    ].map((rating, index) =>
      review(wordId, ago((50 - index * 10) * DAY), rate(rating)),
    );

    await Promise.all(reviews.map((item) => send([item])));

    const logs = await readLogs(wordId);
    expect(logs.map(({ id }) => id)).toEqual(reviews.map(({ id }) => id));
    const expected = replay(
      wordId,
      logs.map(({ rating, reviewedAt }) => [rating, reviewedAt]),
    );
    expect(await readState(wordId)).toMatchObject(expected);
    expect(logs[4].stateAfter).toEqual(expected);
  });

  it('should reach the same state for 20 random orders from two devices', async () => {
    const now = new Date();
    jest.useFakeTimers({
      doNotFake: [
        'nextTick',
        'setImmediate',
        'setTimeout',
        'setInterval',
        'clearTimeout',
        'clearInterval',
        'queueMicrotask',
      ],
      now,
    });
    try {
      const wordId = await addWord();
      const reviews = [
        learn,
        passed,
        rate(MemoryRating.HARD),
        rate(MemoryRating.AGAIN),
        { ...passed, hintsUsed: 1 },
        rate(MemoryRating.EASY),
      ].map((evidence, index) =>
        review(wordId, ago((40 - index * 5) * DAY), evidence),
      );
      const states: unknown[] = [];
      for (let order = 0; order < 20; order++) {
        await dataSource.query(
          'TRUNCATE vocab_memory_states, vocab_review_logs',
        );
        const shuffled =
          order === 0
            ? [...reviews].sort(compareReviews)
            : reviews
                .map((item) => ({ item, key: Math.random() }))
                .sort((a, b) => a.key - b.key)
                .map(({ item }) => item);
        for (const item of shuffled) await send([item], now);
        states.push(await readState(wordId));
      }
      for (const state of states) expect(state).toEqual(states[0]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('should skip only the words that are not available', async () => {
    const mine = await addWord();
    const removed = await addWord();
    await dataSource.getRepository(WordEntity).delete(removed);
    const { id: foreignFolder } = await dataSource
      .getRepository(FolderEntity)
      .save({ name: { en: 'Other' }, authorId: await addUser() });
    const foreign = await addWord(foreignFolder);

    const results = await send(
      [mine, removed, foreign].map((id) => review(id, ago(1000))),
    );

    expect(results.map(({ outcome, reason }) => [outcome, reason])).toEqual([
      ['APPLIED', null],
      ['SKIPPED', 'WORD_NOT_AVAILABLE'],
      ['SKIPPED', 'WORD_NOT_AVAILABLE'],
    ]);
    expect(results[1]).toMatchObject({ memory: null, nextIntervals: null });
  });

  it.each([3 * HOUR, -3 * HOUR])(
    'should correct a device clock that is off by %i ms',
    async (offset) => {
      const wordId = await addWord();
      const device = (ms: number) => new Date(ago(ms).getTime() + offset);
      const real = ago(10 * 60_000);

      await send([review(wordId, device(10 * 60_000))], device(0));

      const [{ reviewedAt }] = await readLogs(wordId);
      expect(Math.abs(reviewedAt.getTime() - real.getTime())).toBeLessThan(
        5000,
      );
    },
  );

  it('should keep times between the account creation and now', async () => {
    accountCreatedAt = ago(DAY);
    const [early, future] = [await addWord(), await addWord()];

    await send([review(early, ago(30 * DAY)), review(future, ago(-HOUR))]);

    const [earlyLog] = await readLogs(early);
    const [futureLog] = await readLogs(future);
    expect(earlyLog.reviewedAt).toEqual(accountCreatedAt);
    expect(futureLog.reviewedAt).toEqual(futureLog.receivedAt);
  });

  it('should schedule an old review without counting it as activity', async () => {
    const wordId = await addWord();

    await send([review(wordId, ago(40 * DAY))]);

    const [log] = await readLogs(wordId);
    expect(await readState(wordId)).toMatchObject(
      replay(wordId, [[MemoryRating.GOOD, log.reviewedAt]]),
    );
    expect(studied).toEqual([]);
  });

  it('should count a word once a day, also after an undo', async () => {
    const wordId = await addWord();
    const day = Math.floor(Date.now() / DAY) * DAY - DAY;
    const first = review(wordId, new Date(day + HOUR));
    await send([first]);
    await undo(first.id);
    await send([
      review(wordId, new Date(day + 2 * HOUR)),
      review(wordId, new Date(day + 3 * HOUR)),
    ]);

    expect(studied).toEqual([
      expect.objectContaining({
        wordId,
        localDate: new Date(day).toISOString().slice(0, 10),
      }),
    ]);
  });

  it('should undo only the latest review, and answer again for an undone one', async () => {
    const wordId = await addWord();
    const [first, second] = [
      review(wordId, ago(2 * DAY)),
      review(wordId, ago(DAY)),
    ];
    await send([first]);
    const before = await readState(wordId);
    await send([second]);

    await expect(undo(first.id)).rejects.toMatchObject({ httpStatus: 409 });
    const undone = await undo(second.id);
    expect(await undo(second.id)).toMatchObject({ wordId });

    expect(undone.wordId).toBe(wordId);
    expect(await readState(wordId)).toEqual(before);
    const logs = await readLogs(wordId);
    expect(logs[1].status).toBe(ReviewStatus.UNDONE);

    await undo(first.id);
    expect(await readState(wordId)).toBeNull();
  });

  it('should count the 24 hours of undo from the first arrival', async () => {
    const wordId = await addWord();
    const item = review(wordId, ago(3 * DAY));
    await send([item]);
    await age(item.id, ago(25 * HOUR));
    await send([item]);

    await expect(undo(item.id)).rejects.toMatchObject({ httpStatus: 409 });

    await age(item.id, ago(HOUR));
    expect((await undo(item.id)).memory.level).toBe(0);
  });

  it('should hide the reviews of other learners', async () => {
    const wordId = await addWord();
    const item = review(wordId, ago(1000));
    await send([item]);
    const before = await readLogs(wordId);
    const owner = userId;

    await expect(undo(item.id, randomUUID())).rejects.toMatchObject({
      code: 'VOCAB_REVIEW_NOT_FOUND',
    });
    userId = await addUser();
    expect((await send([item]))[0].outcome).toBe('APPLIED');

    userId = owner;
    expect(await readLogs(wordId)).toEqual(before);
  });

  it('should reset a word, keep its log and learn it again', async () => {
    const wordId = await addWord();
    await send([review(wordId, ago(DAY))]);

    const { memory } = await resetHandler.execute(
      new ResetWordCommand(userId, wordId),
    );

    expect(memory).toEqual({
      stage: 'NEW',
      level: 0,
      isDue: false,
      dueAt: null,
      lastReviewedAt: null,
      intervalDays: null,
      recallPercent: null,
    });
    expect((await readLogs(wordId))[0].status).toBe(ReviewStatus.RESET);
    const [late] = await send([review(wordId, ago(HOUR))]);
    expect(late).toMatchObject({
      outcome: 'APPLIED',
      memory: { stage: 'NEW' },
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const [again] = await send([review(wordId, new Date(), learn)]);
    expect(again).toMatchObject({
      outcome: 'APPLIED',
      memory: { stage: 'LEARNING' },
    });

    const other = await addWord();
    await resetHandler.execute(new ResetWordCommand(userId, other));
    expect(await readState(other)).toBeNull();
    await expect(
      resetHandler.execute(new ResetWordCommand(userId, randomUUID())),
    ).rejects.toMatchObject({ code: 'VOCAB_WORD_NOT_FOUND' });
  });

  it('should store nothing when writing the log fails', async () => {
    const wordId = await addWord();
    await dataSource.query(
      'ALTER TABLE vocab_review_logs ADD CONSTRAINT fail CHECK (rating <> 2) NOT VALID',
    );
    try {
      await expect(
        send([
          review(wordId, ago(DAY)),
          review(wordId, ago(1000), rate(MemoryRating.HARD)),
        ]),
      ).rejects.toThrow();
    } finally {
      await dataSource.query(
        'ALTER TABLE vocab_review_logs DROP CONSTRAINT fail',
      );
    }

    expect(await readState(wordId)).toBeNull();
    expect(await readLogs(wordId)).toEqual([]);
    expect(studied).toEqual([]);
  });
});
