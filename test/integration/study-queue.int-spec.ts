import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import type { ILearnerCalendars } from '../../src/contexts/vocabulary/application/ports/learner-calendar';
import { UpdateStudySettingsCommand } from '../../src/contexts/vocabulary/application/commands/update-study-settings.command';
import { UpdateStudySettingsHandler } from '../../src/contexts/vocabulary/application/commands/update-study-settings.handler';
import { GetStudyQueueHandler } from '../../src/contexts/vocabulary/application/queries/get-study-queue.handler';
import { GetStudyQueueQuery } from '../../src/contexts/vocabulary/application/queries/get-study-queue.query';
import { GetStudySettingsHandler } from '../../src/contexts/vocabulary/application/queries/get-study-settings.handler';
import { GetStudySettingsQuery } from '../../src/contexts/vocabulary/application/queries/get-study-settings.query';
import { MemoryScheduler } from '../../src/contexts/vocabulary/domain/memory/memory-scheduler';
import { MEMORY_SCHEDULER_CONFIG } from '../../src/contexts/vocabulary/domain/memory/memory-scheduler.config';
import {
  MemoryRating,
  MemoryStage,
  type MemoryState,
  NEW_MEMORY_STATE,
} from '../../src/contexts/vocabulary/domain/memory/memory-state';
import {
  ReviewKind,
  ReviewStatus,
} from '../../src/contexts/vocabulary/domain/memory/review';
import { StudyMode } from '../../src/contexts/vocabulary/domain/memory/study-queue';
import { MemoryOrigin } from '../../src/contexts/vocabulary/domain/memory/word-memory';
import { DefinitionEntity } from '../../src/contexts/vocabulary/infrastructure/entities/definition.entity';
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { MemoryStateEntity } from '../../src/contexts/vocabulary/infrastructure/entities/memory-state.entity';
import { ReviewLogEntity } from '../../src/contexts/vocabulary/infrastructure/entities/review-log.entity';
import { StudySettingsEntity } from '../../src/contexts/vocabulary/infrastructure/entities/study-settings.entity';
import { TopicEntity } from '../../src/contexts/vocabulary/infrastructure/entities/topic.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { FolderRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/folder.repository';
import { StudyPreferencesRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/study-preferences.repository';
import { StudyQueueRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/study-queue.repository';
import { StudySettingsRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/study-settings.repository';
import { createTestDatabase, TestDatabase } from './support/test-database';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const past = new Date(Date.now() - HOUR);

const reviewState: MemoryState = {
  ...NEW_MEMORY_STATE,
  stage: MemoryStage.REVIEW,
  level: 3,
  stability: 5,
  stabilityFast: 5,
  difficulty: 5,
  intervalDays: 4,
  reps: 3,
  dueAt: past,
  lastReviewedAt: new Date(past.getTime() - 4 * DAY),
};
const calendars: ILearnerCalendars = {
  findByUserId: () =>
    Promise.resolve({
      timeZone: 'UTC',
      accountCreatedAt: new Date(0),
      toLocalDate: (time) => time.toISOString().slice(0, 10),
      getStudyTime: (now) => ({
        now,
        endOfDay: new Date((Math.floor(now.getTime() / DAY) + 1) * DAY),
      }),
    }),
};

describe('Study queue on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;
  let handler: GetStudyQueueHandler;
  let settings: StudySettingsRepository;
  let userId: string;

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
    settings = new StudySettingsRepository(
      dataSource.getRepository(StudySettingsEntity),
    );
    handler = new GetStudyQueueHandler(
      new StudyQueueRepository(dataSource),
      settings,
      new StudyPreferencesRepository(dataSource),
      new FolderRepository(dataSource.getRepository(FolderEntity)),
      calendars,
      await MemoryScheduler.create(),
    );
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE vocab_folders, vocab_words CASCADE');
    userId = await addUser();
  });

  const addFolder = (change: Partial<FolderEntity> = {}) =>
    dataSource
      .getRepository(FolderEntity)
      .save({ name: { en: 'Mine' }, authorId: userId, ...change });
  const addTopic = (folderId: string, en: string, orderIndex: number) =>
    dataSource
      .getRepository(TopicEntity)
      .save({ folderId, name: { en }, orderIndex });
  const addWord = async (
    term: string,
    cards: Array<Pick<FlashcardEntity, 'folderId'> & { topicId?: string }>,
    state?: Partial<MemoryState>,
  ): Promise<string> => {
    const { id: wordId } = await dataSource
      .getRepository(WordEntity)
      .save({ term });
    await dataSource
      .getRepository(FlashcardEntity)
      .save(cards.map((card) => ({ ...card, wordId })));
    if (state) {
      await dataSource.getRepository(MemoryStateEntity).insert({
        ...reviewState,
        ...state,
        userId,
        wordId,
        origin: MemoryOrigin.REVIEW,
        configId: MEMORY_SCHEDULER_CONFIG.id,
      });
    }
    return wordId;
  };
  const getQueue = (
    mode = StudyMode.LEARN,
    scope: { folderId?: string; topic?: string } = {},
    ignoreDailyLimits = false,
  ) =>
    handler.execute(
      new GetStudyQueueQuery(
        { userId, ...scope },
        mode,
        200,
        undefined,
        ignoreDailyLimits,
      ),
    );
  const getTerms = async (...args: Parameters<typeof getQueue>) =>
    (await getQueue(...args)).items.map(({ term }) => term);

  it('should offer a word of two folders once, with the card of the own or requested folder', async () => {
    const system = await addFolder({
      name: { en: 'System' },
      isSystem: true,
      authorId: await addUser(),
    });
    const mine = await addFolder();
    const wordId = await addWord(
      'shared',
      [{ folderId: system.id }, { folderId: mine.id }],
      {},
    );
    await dataSource.getRepository(DefinitionEntity).save({
      wordId,
      partOfSpeech: 'noun',
      definition: { en: 'x' },
    });

    const { items, summary } = await getQueue();
    const inSystem = await getQueue(StudyMode.LEARN, { folderId: system.id });

    expect(summary.dueCount).toBe(1);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      wordId,
      folderId: mine.id,
      folderName: { en: 'Mine' },
      topic: null,
      memory: { stage: 'REVIEW', level: 3, isDue: true },
      definitions: [{ partOfSpeech: 'noun', pronunciation: null }],
    });
    expect(items[0].nextIntervals.good).toBeGreaterThan(DAY / 1000);
    expect(inSystem.items[0].folderId).toBe(system.id);
  });

  it('should order new words by folder and topic, and hide foreign folders', async () => {
    const system = await addFolder({
      isSystem: true,
      authorId: await addUser(),
    });
    const mine = await addFolder();
    const foreign = await addFolder({ authorId: await addUser() });
    const [last, first] = [
      await addTopic(mine.id, 'Last', 2),
      await addTopic(mine.id, 'First', 1),
    ];
    await addWord('system', [{ folderId: system.id }]);
    await addWord('no topic', [{ folderId: mine.id }]);
    await addWord('last', [{ folderId: mine.id, topicId: last.id }]);
    await addWord('first', [{ folderId: mine.id, topicId: first.id }]);
    await addWord('foreign', [{ folderId: foreign.id }]);
    await addWord('foreign due', [{ folderId: foreign.id }], {});

    expect(await getTerms()).toEqual(['first', 'last', 'no topic', 'system']);
    for (const topic of [first.id, 'First']) {
      expect(
        await getTerms(StudyMode.LEARN, { folderId: mine.id, topic }),
      ).toEqual(['first']);
    }
    for (const folderId of [foreign.id, randomUUID()]) {
      await expect(
        getQueue(StudyMode.LEARN, { folderId }),
      ).rejects.toMatchObject({ code: 'VOCAB_FOLDER_NOT_FOUND' });
    }
  });

  it('should count what was studied today and apply new limits at once', async () => {
    const { id: folderId } = await addFolder();
    const cards = [{ folderId }];
    const today = new Date().toISOString().slice(0, 10);
    const log = (
      wordId: string,
      stateBefore: MemoryState | null,
      change: Partial<ReviewLogEntity> = {},
    ) => ({
      id: randomUUID(),
      userId,
      wordId,
      kind: ReviewKind.SELF_RATING,
      evidence: {
        kind: ReviewKind.SELF_RATING as const,
        rating: MemoryRating.GOOD,
        answerMs: null,
      },
      rating: MemoryRating.GOOD,
      reviewedAt: past,
      receivedAt: past,
      localDate: today,
      timeZone: 'UTC',
      stateBefore,
      stateAfter: reviewState,
      status: ReviewStatus.ACTIVE,
      configId: MEMORY_SCHEDULER_CONFIG.id,
      ...change,
    });
    const notDue = { dueAt: new Date(Date.now() + 3 * DAY) };
    const [started, reviewed, undone] = [
      await addWord('started', cards, notDue),
      await addWord('reviewed', cards, notDue),
      await addWord('undone', cards),
    ];
    await addWord('unseen', cards);
    await dataSource
      .getRepository(ReviewLogEntity)
      .save([
        log(started, null),
        log(started, reviewState),
        log(reviewed, reviewState),
        log(reviewed, reviewState),
        log(undone, null, { status: ReviewStatus.UNDONE }),
        log(reviewed, null, { localDate: '2020-01-01' }),
      ]);

    const { items, summary } = await getQueue();
    expect(items.map(({ term }) => term)).toEqual(['undone', 'unseen']);
    expect(summary).toMatchObject({
      newToday: 1,
      reviewsToday: 2,
      newPerDay: 10,
      reviewsPerDay: 100,
      newPausedReason: null,
    });

    await new UpdateStudySettingsHandler(settings).execute(
      new UpdateStudySettingsCommand(userId, {
        newPerDay: 1,
        reviewsPerDay: 10,
      }),
    );
    const limited = await getQueue();
    expect(limited.items).toEqual([]);
    expect(limited.summary.newPausedReason).toBe('DAILY_LIMIT');
    expect(
      await new GetStudySettingsHandler(settings).execute(
        new GetStudySettingsQuery(userId),
      ),
    ).toEqual({ newPerDay: 1, reviewsPerDay: 10 });
    expect(await getTerms(StudyMode.NEW, {}, true)).toHaveLength(2);
    expect(await getTerms(StudyMode.AHEAD)).toHaveLength(2);
  });

  it('should answer in under 500 ms for 5,000 words with a fixed number of queries', async () => {
    const { id: folderId } = await addFolder();
    await dataSource.query(
      `WITH words AS (
         INSERT INTO vocab_words (term)
         SELECT 'w' || n FROM generate_series(1, 5000) AS n RETURNING id
       ), cards AS (
         INSERT INTO vocab_flashcards ("folderId", "wordId")
         SELECT $1::uuid, id FROM words
       )
       INSERT INTO vocab_memory_states
         ("userId", "wordId", stage, stability, "stabilityFast", difficulty, "intervalDays",
          "dueAt", "lastReviewedAt", "learningStep", reps, lapses, level, origin, "configId")
       SELECT $2::uuid, id, 'REVIEW', 5, 5, 5, 4, now() - interval '1 day',
          now() - interval '5 days', 0, 3, 0, 3, 'REVIEW', $3 FROM words`,
      [folderId, userId, MEMORY_SCHEDULER_CONFIG.id],
    );
    await dataSource.query('ANALYZE');
    const runners = jest.spyOn(dataSource, 'createQueryRunner');
    await getQueue();
    const queries = runners.mock.calls.length;
    runners.mockRestore();

    const times: number[] = [];
    for (let run = 0; run < 5; run++) {
      const start = performance.now();
      const { items, summary } = await getQueue();
      times.push(performance.now() - start);
      expect(items).toHaveLength(100);
      expect(summary.dueCount).toBe(5000);
    }

    expect(queries).toBeLessThanOrEqual(8);
    expect(times.sort((a, b) => a - b)[2]).toBeLessThan(500);
  });
});
