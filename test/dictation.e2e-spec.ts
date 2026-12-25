import { randomUUID } from 'crypto';
import { ActivityLogEntity } from '../src/contexts/material/infrastructure/entities/activity-log.entity';
import { MaterialEntity } from '../src/contexts/material/infrastructure/entities/material.entity';
import { TranscriptEntity } from '../src/contexts/material/infrastructure/entities/transcript.entity';
import {
  MaterialLevel,
  MaterialType,
} from '../src/contexts/material/domain/enums/material.enum';
import { ActivityEntity } from '../src/contexts/progress/infrastructure/entities/activity.entity';
import { LearningProfileEntity } from '../src/contexts/progress/infrastructure/entities/learning-profile.entity';
import { UserEntity } from '../src/contexts/iam/infrastructure/entities/user.entity';
import { WordsStudiedEvent } from '../src/shared/domain/events/words-studied.event';
import { TranslationStatus } from '../src/shared/constants/enums';
import { EventBus } from '@nestjs/cqrs';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const MATERIALS = '/api/materials';
const SENTENCES = [
  { en: 'Good morning.', vi: 'Chào buổi sáng.' },
  { en: 'Sure, what do you need?', vi: 'Được chứ, bạn cần gì?' },
  { en: 'See you later.', vi: 'Hẹn gặp lại.' },
];

interface Result {
  score: number;
  bestScore: number;
  correctCount: number;
  xpEarned: number;
  alreadyRewardedToday: boolean;
  results: { userInput: string; score: number }[];
}

describe('Dictation (e2e)', () => {
  let test: TestApp;
  let user: SignedInUser;

  beforeAll(async () => {
    test = await createTestApp();
  });

  beforeEach(async () => {
    user = await test.signIn(`${randomUUID()}@example.com`);
  });

  afterAll(() => test?.close());

  const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
    test.app.inject({
      method,
      url: `${MATERIALS}${url}`,
      payload,
      headers: { ...user.headers, 'x-forwarded-for': randomAddress() },
    });

  const createLesson = async (
    values: Partial<MaterialEntity> = {},
    texts = SENTENCES,
  ) => {
    const material = await test.dataSource.getRepository(MaterialEntity).save({
      slug: `a2-${randomUUID()}`,
      title: { en: 'A question', vi: 'Một câu hỏi' },
      type: MaterialType.AUDIO,
      level: MaterialLevel.A2,
      duration: 12,
      mediaUrl: '/audio/dictation/a2-a-question.mp3',
      translationStatus: TranslationStatus.AI_UNREVIEWED,
      sources: { text: { source: 'AI', license: 'Original content' } },
      ...values,
    });
    // Stored in reverse, so that reading them in order takes a sort.
    const rows = await test.dataSource.getRepository(TranscriptEntity).save(
      texts
        .map((text, index) => ({
          materialId: material.id,
          sequenceNumber: index + 1,
          text,
          startTime: index,
          endTime: index + 0.5,
        }))
        .reverse(),
    );
    const sentenceIds = rows.map(({ id }) => id).reverse();
    return { id: material.id, sentenceIds };
  };
  type Lesson = Awaited<ReturnType<typeof createLesson>>;

  const submit = (lesson: Lesson, inputs: string[]) =>
    call('POST', '/dictation', {
      materialId: lesson.id,
      answers: inputs.map((userInput, index) => ({
        transcriptId: lesson.sentenceIds[index],
        userInput,
      })),
    });
  const submitted = async (lesson: Lesson, inputs: string[]) => {
    const response = await submit(lesson, inputs);
    expect(response.statusCode).toBe(201);
    return response.json<{ data: Result }>().data;
  };
  const activities = () =>
    test.dataSource.getRepository(ActivityEntity).findBy({ userId: user.id });
  const attempts = () =>
    test.dataSource
      .getRepository(ActivityLogEntity)
      .findBy({ userId: user.id });
  const profile = () =>
    test.dataSource
      .getRepository(LearningProfileEntity)
      .findOneBy({ userId: user.id });
  // The reward is written after the answer was sent.
  const waitFor = async (isDone: () => Promise<boolean>) => {
    const deadline = Date.now() + 5000;
    while (!(await isDone())) {
      if (Date.now() > deadline) throw new Error('Nothing was recorded');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };
  const PERFECT = ['good morning', 'sure what do you need', 'see you later'];

  it.each([
    ['GET', ''],
    ['GET', `/${randomUUID()}`],
    ['POST', '/dictation'],
  ] as const)('should answer 401 to a guest on %s %p', async (method, url) => {
    const response = await test.app.inject({
      method,
      url: `${MATERIALS}${url}`,
      headers: { 'x-forwarded-for': randomAddress() },
    });

    expect(response.statusCode).toBe(401);
  });

  describe('reading lessons', () => {
    it('should not send any sentence or translation of a lesson with audio', async () => {
      const lesson = await createLesson();

      const detail = await call('GET', `/${lesson.id}`);
      const list = await call('GET', '?limit=500');

      expect([detail.statusCode, list.statusCode]).toEqual([200, 200]);
      for (const { en, vi } of SENTENCES) {
        expect(detail.body + list.body).not.toContain(en);
        expect(detail.body + list.body).not.toContain(vi);
      }
      expect(detail.json<{ data: object }>().data).toEqual({
        id: lesson.id,
        title: { en: 'A question', vi: 'Một câu hỏi' },
        description: null,
        type: 'AUDIO',
        level: 'A2',
        duration: 12,
        thumbnailUrl: null,
        sentenceCount: 3,
        hasAudio: true,
        bestScore: null,
        mediaUrl: '/audio/dictation/a2-a-question.mp3',
        translationStatus: 'AI_UNREVIEWED',
        sentences: lesson.sentenceIds.map((id, index) => ({
          id,
          sequenceNumber: index + 1,
          startTime: index,
          endTime: index + 0.5,
          speechText: null,
        })),
      });
    });

    it('should send only the English sentence when there is no audio', async () => {
      const lesson = await createLesson({ mediaUrl: null });

      const response = await call('GET', `/${lesson.id}`);

      const { data } = response.json<{
        data: { hasAudio: boolean; sentences: Record<string, unknown>[] };
      }>();
      expect(data.hasAudio).toBe(false);
      expect(data.sentences).toEqual(
        SENTENCES.map(({ en }, index) => ({
          id: lesson.sentenceIds[index],
          sequenceNumber: index + 1,
          startTime: null,
          endTime: null,
          speechText: en,
        })),
      );
      for (const { en, vi } of SENTENCES) {
        expect(response.body.split(en)).toHaveLength(2);
        expect(response.body).not.toContain(vi);
      }
    });

    it('should list lessons by level and slug without hidden ones', async () => {
      await test.dataSource.query('DELETE FROM "materials"');
      const [c1, a1b, none, a1a] = [
        await createLesson({ slug: 'c1-x', level: MaterialLevel.C1 }),
        await createLesson({ slug: 'a1-b', level: MaterialLevel.A1 }),
        await createLesson({ slug: 'a0-none', level: null }),
        await createLesson({ slug: 'a1-a', level: MaterialLevel.A1 }),
      ];
      const hidden = [
        await createLesson({ slug: null }),
        await createLesson({}, []),
      ];
      const idsOf = async (query: string) => {
        const response = await call('GET', query);
        const { data } = response.json<{
          data: { items: { id: string }[]; meta: { totalItems: number } };
        }>();
        return [data.items.map(({ id }) => id), data.meta.totalItems];
      };

      expect(await idsOf('')).toEqual([[a1a.id, a1b.id, c1.id, none.id], 4]);
      expect(await idsOf('?page=2&limit=1')).toEqual([[a1b.id], 4]);
      expect(await idsOf('?type=AUDIO&level=A1')).toEqual([
        [a1a.id, a1b.id],
        2,
      ]);
      expect(await idsOf('?level=B2')).toEqual([[], 0]);
      for (const { id } of hidden) {
        expect((await call('GET', `/${id}`)).statusCode).toBe(404);
        expect(
          (await submit({ id, sentenceIds: [randomUUID()] }, ['a'])).json(),
        ).toMatchObject({ code: 'MATERIAL_NOT_FOUND' });
      }
    });

    it.each([
      ['?level=A9', 400, 'VALIDATION_ERROR'],
      ['?type=SONG', 400, 'VALIDATION_ERROR'],
      ['/abc', 400, 'VALIDATION_ERROR'],
      [`/${randomUUID()}`, 404, 'MATERIAL_NOT_FOUND'],
    ])('should answer to %s with %i %s', async (url, status, code) => {
      const response = await call('GET', url);

      expect(response.statusCode).toBe(status);
      expect(response.json()).toMatchObject({ code });
    });
  });

  describe('submitting', () => {
    it('should reward the first attempt of the day', async () => {
      const lesson = await createLesson();

      const result = await submitted(lesson, ['good morning', 'sure', '']);

      expect(result).toMatchObject({
        materialId: lesson.id,
        score: 40,
        bestScore: 40,
        correctCount: 1,
        sentenceCount: 3,
        xpEarned: 1,
        alreadyRewardedToday: false,
      });
      expect(result.results).toEqual([
        {
          transcriptId: lesson.sentenceIds[0],
          sequenceNumber: 1,
          userInput: 'good morning',
          text: SENTENCES[0],
          score: 100,
          isCorrect: true,
          tokens: [
            { status: 'CORRECT', expected: 'Good', typed: 'good' },
            { status: 'CORRECT', expected: 'morning.', typed: 'morning' },
          ],
        },
        expect.objectContaining({ score: 20, isCorrect: false }),
        expect.objectContaining({ score: 0, userInput: '' }),
      ]);
      await waitFor(async () => (await activities()).length > 0);
      expect(await activities()).toEqual([
        expect.objectContaining({
          type: 'dictation_completed',
          title: 'A question',
          xpEarned: 1,
          durationMinutes: 2,
        }),
      ]);
      expect(await profile()).toMatchObject({ totalXpEarned: 1, streak: 1 });
    });

    it('should keep the best score but give nothing more that day', async () => {
      const lesson = await createLesson();
      await submitted(lesson, ['good morning']);

      const better = await submitted(lesson, PERFECT);
      const worse = await submitted(lesson, ['good']);

      expect(better).toMatchObject({
        score: 100,
        bestScore: 100,
        correctCount: 3,
        xpEarned: 0,
        alreadyRewardedToday: true,
      });
      expect(worse).toMatchObject({ score: 16, bestScore: 100, xpEarned: 0 });
      expect(await attempts()).toHaveLength(3);
      const detail = await call('GET', `/${lesson.id}`);
      expect(detail.json()).toMatchObject({ data: { bestScore: 100 } });
      await waitFor(async () => (await activities()).length > 0);
      expect(await activities()).toHaveLength(1);

      user = await test.signIn(`${randomUUID()}@example.com`);
      const other = await call('GET', `/${lesson.id}`);
      expect(other.json()).toMatchObject({ data: { bestScore: null } });
    });

    it('should reward one of ten attempts that arrive together', async () => {
      const lesson = await createLesson();

      const results = await Promise.all(
        Array.from({ length: 10 }, () => submitted(lesson, PERFECT)),
      );

      expect(results.filter(({ xpEarned }) => xpEarned === 3)).toHaveLength(1);
      expect(
        results.filter(({ alreadyRewardedToday }) => alreadyRewardedToday),
      ).toHaveLength(9);
      expect(await attempts()).toHaveLength(10);
      await waitFor(async () => (await profile()) !== null);
      expect(await activities()).toHaveLength(1);
      expect(await profile()).toMatchObject({ totalXpEarned: 3 });
    });

    it('should reward a lesson again on the next day of the learner', async () => {
      const lesson = await createLesson();
      await test.dataSource
        .getRepository(UserEntity)
        .update({ id: user.id }, { timeZone: 'Pacific/Pago_Pago' });
      await submitted(lesson, PERFECT);
      // The day there is always one behind the day on Kiritimati.
      await test.dataSource
        .getRepository(UserEntity)
        .update({ id: user.id }, { timeZone: 'Pacific/Kiritimati' });

      expect(await submitted(lesson, PERFECT)).toMatchObject({
        xpEarned: 3,
        alreadyRewardedToday: false,
      });
      await waitFor(async () => (await activities()).length === 2);
      const days = (await activities()).map(({ localDate }) => localDate);
      expect(new Set(days).size).toBe(2);
    });

    it('should keep the streak without a correct sentence', async () => {
      const lesson = await createLesson();

      const result = await submitted(lesson, ['good evening']);

      expect(result).toMatchObject({ xpEarned: 0, correctCount: 0 });
      await waitFor(async () => (await profile()) !== null);
      expect(await profile()).toMatchObject({ totalXpEarned: 0, streak: 1 });
    });

    it('should lose no XP while cards are reviewed', async () => {
      const lessons = await Promise.all(
        Array.from({ length: 10 }, () => createLesson()),
      );
      const eventBus = test.app.get(EventBus, { strict: false });

      await Promise.all(
        lessons.map(async (lesson) => {
          eventBus.publish(
            new WordsStudiedEvent(
              user.id,
              [randomUUID(), randomUUID()].map((wordId) => ({
                wordId,
                studiedAt: new Date(),
                localDate: '2026-01-01',
              })),
            ),
          );
          await submitted(lesson, PERFECT);
        }),
      );

      await waitFor(async () => (await activities()).length === 30);
      expect(await profile()).toMatchObject({ totalXpEarned: 50 });
    });

    it('should save nothing when the request is wrong', async () => {
      const lesson = await createLesson();
      const other = await createLesson();
      const [first] = lesson.sentenceIds;
      const answer = { transcriptId: first, userInput: 'good morning' };
      const send = async (payload: object) => {
        const response = await call('POST', '/dictation', payload);
        return [response.statusCode, response.json<{ code: string }>().code];
      };
      const materialId = lesson.id;

      for (const answers of [
        undefined,
        null,
        'text',
        [],
        [null],
        [answer, answer],
        [answer, { ...answer, transcriptId: first.toUpperCase() }],
        [{ ...answer, userInput: '' }],
        [{ ...answer, userInput: " ?!' " }],
        [{ ...answer, userInput: 'a'.repeat(501) }],
        [{ ...answer, userInput: 5 }],
        [{ transcriptId: first }],
        [{ ...answer, transcriptId: 'abc' }],
        Array.from({ length: 101 }, () => ({
          ...answer,
          transcriptId: randomUUID(),
        })),
      ]) {
        expect(await send({ materialId, answers })).toEqual([
          400,
          'VALIDATION_ERROR',
        ]);
      }
      expect(await send({ materialId: 'abc', answers: [answer] })).toEqual([
        400,
        'VALIDATION_ERROR',
      ]);
      expect(
        await send({
          materialId,
          answers: [answer, { ...answer, transcriptId: other.sentenceIds[0] }],
        }),
      ).toEqual([404, 'MATERIAL_TRANSCRIPT_NOT_FOUND']);
      expect(
        await send({ materialId: randomUUID(), answers: [answer] }),
      ).toEqual([404, 'MATERIAL_NOT_FOUND']);
      const video = await createLesson({ type: MaterialType.VIDEO });
      expect((await submit(video, PERFECT)).statusCode).toBe(404);

      expect(await attempts()).toEqual([]);
      expect(await activities()).toEqual([]);
    });
  });
});
