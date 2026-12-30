import { randomUUID } from 'crypto';
import { setTimeout as delay } from 'timers/promises';
import type { FolderFlashcardsResponseDto } from '../src/contexts/vocabulary/application/responses/folder.response.dto';
import type { ForecastDayDto } from '../src/contexts/vocabulary/application/responses/study-forecast.response.dto';
import type { StudyQueueResponseDto } from '../src/contexts/vocabulary/application/responses/study-queue.response.dto';
import type {
  RecordReviewsResponseDto,
  UndoReviewResponseDto,
} from '../src/contexts/vocabulary/application/responses/study-review.response.dto';
import { FlashcardEntity } from '../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { ReviewLogEntity } from '../src/contexts/vocabulary/infrastructure/entities/review-log.entity';
import { WordEntity } from '../src/contexts/vocabulary/infrastructure/entities/word.entity';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const STUDY = '/api/vocabulary/study';
const WORDS = '/api/vocabulary/words';
const MINUTE = 60_000;

describe('Study (e2e)', () => {
  let test: TestApp;
  let user: SignedInUser;
  let folderId: string;
  let wordIds: string[];

  beforeAll(async () => {
    test = await createTestApp();
    const authorId = randomUUID();
    await test.dataSource.query(
      'INSERT INTO iam_users (id, email) VALUES ($1, $2)',
      [authorId, `${authorId}@example.com`],
    );
    const folder = await test.dataSource
      .getRepository(FolderEntity)
      .save({ name: { en: 'System' }, isSystem: true, authorId });
    folderId = folder.id;
    const words = await test.dataSource
      .getRepository(WordEntity)
      .save(Array.from({ length: 3 }, () => ({ term: randomUUID() })));
    wordIds = words.map(({ id }) => id);
    await test.dataSource
      .getRepository(FlashcardEntity)
      .save(wordIds.map((wordId) => ({ folderId, wordId })));
  });

  afterAll(() => test?.close());

  beforeEach(async () => {
    user = await test.signIn(`${randomUUID()}@example.com`);
    await test.dataSource.query(
      `UPDATE iam_users SET created_at = now() - interval '30 days' WHERE id = $1`,
      [user.id],
    );
  });

  const call = async <T>(
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    payload?: object,
    learner: SignedInUser | null = user,
  ) => {
    const response = await test.app.inject({
      method,
      url,
      payload,
      headers: { ...learner?.headers, 'x-forwarded-for': randomAddress() },
    });
    const body = response.json<{ code: string; data: T }>();
    return { status: response.statusCode, code: body.code, data: body.data };
  };
  const review = (wordId: string, change: object = {}) => ({
    id: randomUUID(),
    wordId,
    reviewedAt: new Date().toISOString(),
    kind: 'SELF_RATING',
    rating: 'GOOD',
    ...change,
  });
  const send = (...reviews: object[]) =>
    call<RecordReviewsResponseDto>('POST', `${STUDY}/reviews`, {
      sentAt: new Date().toISOString(),
      reviews,
    });
  const undo = (id: string, learner = user) =>
    call<UndoReviewResponseDto>(
      'POST',
      `${STUDY}/reviews/${id}/undo`,
      undefined,
      learner,
    );
  const getQueue = (query: string) =>
    call<StudyQueueResponseDto>('GET', `${STUDY}/queue?${query}`);
  const countLogs = () =>
    test.dataSource.getRepository(ReviewLogEntity).countBy({ userId: user.id });

  it('should answer 401 to a guest on every endpoint', async () => {
    const id = randomUUID();
    for (const [method, path] of [
      ['GET', 'queue?mode=LEARN'],
      ['GET', 'forecast'],
      ['POST', 'reviews'],
      ['POST', `reviews/${id}/undo`],
      ['POST', `words/${id}/reset`],
      ['GET', 'settings'],
      ['PUT', 'settings'],
    ] as const) {
      const { status } = await call(
        method,
        `${STUDY}/${path}`,
        undefined,
        null,
      );
      expect([path, status]).toEqual([path, 401]);
    }
  });

  it('should learn a word from the queue, and show it everywhere', async () => {
    const queue = await getQueue(`mode=LEARN&folderId=${folderId}&newLimit=2`);
    expect(queue.status).toBe(200);
    expect(queue.data.items).toHaveLength(2);
    expect(queue.data.summary).toEqual({
      dueCount: 0,
      newCount: 3,
      newToday: 0,
      newPerDay: 10,
      reviewsToday: 0,
      reviewsPerDay: 100,
      newPausedReason: null,
      isReviewLimitReached: false,
    });
    const [{ wordId, memory }] = queue.data.items;
    expect(memory).toEqual({
      stage: 'NEW',
      level: 0,
      isDue: false,
      dueAt: null,
      lastReviewedAt: null,
      intervalDays: null,
      recallPercent: null,
    });

    const learned = await send(
      review(wordId, {
        kind: 'INTRO',
        rating: undefined,
        answer: 'LEARN',
        reviewedAt: new Date(Date.now() - MINUTE).toISOString(),
      }),
      review(wordId, {
        kind: 'EXERCISE',
        rating: undefined,
        result: 'PASSED',
        exercises: ['CHOICE_MEANING', 'TYPING'],
      }),
    );

    expect(learned.status).toBe(200);
    const [, result] = learned.data.results;
    expect(result).toMatchObject({
      wordId,
      outcome: 'APPLIED',
      reason: null,
      memory: { stage: 'REVIEW', level: 2, isDue: false, recallPercent: 100 },
    });
    expect(Object.keys(result.nextIntervals ?? {})).toEqual([
      'again',
      'hard',
      'good',
      'easy',
    ]);

    const list = await call<FolderFlashcardsResponseDto>(
      'GET',
      `${WORDS}/folders/${folderId}/words`,
    );
    const listed = list.data.items.find((item) => item.wordId === wordId);
    expect(listed?.memory).toMatchObject({ stage: 'REVIEW', level: 2 });
    for (const field of ['level', 'learningStep', 'masteryScore', 'isWilted']) {
      expect(listed).not.toHaveProperty(field);
    }
    expect(await call('GET', `${WORDS}/folders/${folderId}`)).toMatchObject({
      data: { learnedCount: 1, dueCount: 0 },
    });
    expect(await call('GET', `${WORDS}/overview`)).toMatchObject({
      data: { totalLearnedWords: 1, dueCount: 0, frequentlyMissedWords: [] },
    });
    await delay(200);
    expect(await call('GET', '/api/progress/activities')).toMatchObject({
      data: { items: [{ count: 1, xpEarned: 1 }] },
    });
  });

  it('should count a review sent again in another case once (AC-162, AC-194)', async () => {
    const item = review(wordIds[0]);
    await send(item);

    const again = await send({ ...item, id: item.id.toUpperCase() });
    expect(again.data.results).toMatchObject([
      { id: item.id, outcome: 'DUPLICATE', memory: { stage: 'REVIEW' } },
    ]);

    const both = await send(
      review(wordIds[1], { id: item.id }),
      review(wordIds[1], { id: item.id.toUpperCase() }),
    );
    expect([both.status, both.code]).toEqual([400, 'VALIDATION_ERROR']);
    expect(await countLogs()).toBe(1);
  });

  it('should refuse a malformed request and write nothing (AC-149)', async () => {
    const good = review(wordIds[0]);
    for (const change of [
      {
        kind: 'EXERCISE',
        rating: undefined,
        result: 'PASSED',
        exercises: ['CHOICE_TERM'],
      },
      { rating: undefined },
      { rating: 3 },
      { answer: 'KNOWN' },
      { reviewedAt: 'yesterday' },
      { wordId: 'x' },
    ]) {
      const { status, code } = await send(good, review(wordIds[1], change));
      expect([change, status, code]).toEqual([change, 400, 'VALIDATION_ERROR']);
    }
    expect((await send()).status).toBe(400);
    expect(await countLogs()).toBe(0);
  });

  it('should skip a word that is gone and record the others (AC-165)', async () => {
    const { data } = await send(review(randomUUID()), review(wordIds[0]));

    expect(data.results).toMatchObject([
      {
        outcome: 'SKIPPED',
        reason: 'WORD_NOT_AVAILABLE',
        memory: null,
        nextIntervals: null,
      },
      { outcome: 'APPLIED', reason: null },
    ]);
  });

  it('should undo the latest review only, and hide those of others', async () => {
    const first = review(wordIds[0], {
      reviewedAt: new Date(Date.now() - MINUTE).toISOString(),
    });
    const latest = review(wordIds[0]);
    const { data } = await send(first, latest);

    expect(await undo(first.id)).toMatchObject({
      status: 409,
      code: 'VOCAB_REVIEW_NOT_UNDOABLE',
    });
    for (let count = 0; count < 2; count++) {
      const undone = await undo(latest.id.toUpperCase());
      expect(undone.status).toBe(200);
      expect(undone.data.wordId).toBe(wordIds[0]);
      expect(undone.data.memory).toMatchObject({ stage: 'REVIEW' });
      expect(undone.data.memory.dueAt).not.toBe(data.results[1].memory?.dueAt);
      expect(undone.data.nextIntervals.good).toBeGreaterThan(0);
    }

    const other = await test.signIn(`${randomUUID()}@example.com`);
    expect(await undo(first.id, other)).toMatchObject({
      status: 404,
      code: 'VOCAB_REVIEW_NOT_FOUND',
    });
    expect((await undo('x')).status).toBe(400);
  });

  it('should reset a word, and answer 404 for a word out of sight', async () => {
    const reset = (wordId: string) =>
      call('POST', `${STUDY}/words/${wordId}/reset`);
    await send(review(wordIds[0]));

    for (const id of [wordIds[0], wordIds[0].toUpperCase(), wordIds[1]]) {
      expect(await reset(id)).toMatchObject({
        status: 200,
        data: { wordId: id.toLowerCase(), memory: { stage: 'NEW', level: 0 } },
      });
    }
    expect(await reset(randomUUID())).toMatchObject({
      status: 404,
      code: 'VOCAB_WORD_NOT_FOUND',
    });
  });

  it('should save the limits and use them at once (AC-160)', async () => {
    const save = (payload: object) => call('PUT', `${STUDY}/settings`, payload);
    const read = () => call('GET', `${STUDY}/settings`);
    expect((await read()).data).toEqual({ newPerDay: 10, reviewsPerDay: 100 });

    for (const payload of [
      { newPerDay: 101, reviewsPerDay: 100 },
      { newPerDay: 10, reviewsPerDay: 9 },
      { newPerDay: 1.5, reviewsPerDay: 100 },
      { newPerDay: 10 },
    ]) {
      expect((await save(payload)).status).toBe(400);
    }
    const limits = { newPerDay: 0, reviewsPerDay: 1000 };
    expect(await save(limits)).toMatchObject({ status: 200, data: limits });
    expect((await read()).data).toEqual(limits);

    const paused = await getQueue('mode=LEARN');
    expect(paused.data.items).toEqual([]);
    expect(paused.data.summary.newPausedReason).toBe('DAILY_LIMIT');
    const more = await getQueue('mode=NEW&limit=10&ignoreDailyLimits=true');
    expect(more.data.items).toHaveLength(3);
  });

  it('should refuse a bad queue request', async () => {
    for (const query of [
      '',
      'mode=ALL',
      'mode=LEARN&topic=Food',
      'mode=LEARN&limit=201',
      'mode=LEARN&ignoreDailyLimits=1',
    ]) {
      expect([query, (await getQueue(query)).status]).toEqual([query, 400]);
    }
    expect(await getQueue(`mode=LEARN&folderId=${randomUUID()}`)).toMatchObject(
      { status: 404, code: 'VOCAB_FOLDER_NOT_FOUND' },
    );
  });

  it('should no longer have the old review APIs', async () => {
    for (const path of ['review', 'review-batch']) {
      const { status } = await call('POST', `${WORDS}/flashcards/${path}`, {});
      expect(status).toBe(404);
    }
    expect((await call('GET', `${WORDS}/due`)).status).toBe(400);
  });

  it('should fast-track INTRO KNOWN and skip INTRO on an already-started word (AC-152)', async () => {
    const first = await send(
      review(wordIds[0], {
        kind: 'INTRO',
        rating: undefined,
        answer: 'KNOWN',
      }),
    );
    expect(first.status).toBe(200);
    expect(first.data.results[0]).toMatchObject({
      wordId: wordIds[0],
      outcome: 'APPLIED',
      memory: { stage: 'REVIEW' },
    });

    const repeat = await send(
      review(wordIds[0], {
        kind: 'INTRO',
        rating: undefined,
        answer: 'LEARN',
      }),
    );
    expect(repeat.status).toBe(200);
    expect(repeat.data.results[0]).toMatchObject({
      wordId: wordIds[0],
      outcome: 'SKIPPED',
      reason: 'ALREADY_STARTED',
    });
  });

  it('should serve REVIEW, AHEAD, and 7-day forecast consistently (AC-423)', async () => {
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * MINUTE);
    await send(
      review(wordIds[0], {
        reviewedAt: oneWeekAgo.toISOString(),
        kind: 'SELF_RATING',
        rating: 'GOOD',
      }),
    );

    const dueQueue = await getQueue(`mode=REVIEW&folderId=${folderId}`);
    expect(dueQueue.status).toBe(200);
    expect(dueQueue.data.items.map(({ wordId }) => wordId)).toEqual([
      wordIds[0],
    ]);

    const forecast = await call<ForecastDayDto[]>('GET', `${STUDY}/forecast`);
    expect(forecast.status).toBe(200);
    expect(forecast.data).toHaveLength(7);
    expect(forecast.data[0].dueCount).toBe(dueQueue.data.summary.dueCount);

    await send(
      review(wordIds[0], {
        kind: 'SELF_RATING',
        rating: 'GOOD',
      }),
    );

    const afterReview = await getQueue(`mode=REVIEW&folderId=${folderId}`);
    expect(afterReview.data.items).toEqual([]);
    const ahead = await getQueue(`mode=AHEAD&folderId=${folderId}`);
    expect(ahead.data.items.map(({ wordId }) => wordId)).toEqual([wordIds[0]]);
  });

  it('should share memory across folders and hide words in another private folder (AC-153, AC-425)', async () => {
    const otherUser = await test.signIn(`${randomUUID()}@example.com`);
    const secondFolder = await test.dataSource
      .getRepository(FolderEntity)
      .save({
        name: { en: 'Second' },
        isSystem: false,
        authorId: user.id,
      });
    const privateFolder = await test.dataSource
      .getRepository(FolderEntity)
      .save({
        name: { en: 'Other Private' },
        isSystem: false,
        authorId: otherUser.id,
      });
    const privateWord = await test.dataSource
      .getRepository(WordEntity)
      .save({ term: `priv-${randomUUID()}` });
    await test.dataSource.getRepository(FlashcardEntity).save([
      { folderId: secondFolder.id, wordId: wordIds[0] },
      { folderId: privateFolder.id, wordId: privateWord.id },
    ]);

    await send(review(wordIds[0]));

    const secondList = await call<FolderFlashcardsResponseDto>(
      'GET',
      `${WORDS}/folders/${secondFolder.id}/words`,
    );
    expect(secondList.data.items[0].memory).toMatchObject({
      stage: 'REVIEW',
    });

    const hiddenReview = await send(review(privateWord.id));
    expect(hiddenReview.data.results[0]).toMatchObject({
      wordId: privateWord.id,
      outcome: 'SKIPPED',
      reason: 'WORD_NOT_AVAILABLE',
    });
  });
});
