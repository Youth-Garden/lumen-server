import { QueryBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { GetFolderByIdQuery } from '../../src/contexts/vocabulary/application/queries/get-folder-by-id.query';
import { GetStudyQueueQuery } from '../../src/contexts/vocabulary/application/queries/get-study-queue.query';
import { GetVocabularyOverviewQuery } from '../../src/contexts/vocabulary/application/queries/get-vocabulary-overview.query';
import { ListFolderFlashcardsQuery } from '../../src/contexts/vocabulary/application/queries/list-folder-flashcards.query';
import { ListFolderTopicsQuery } from '../../src/contexts/vocabulary/application/queries/list-folder-topics.query';
import { ListFoldersQuery } from '../../src/contexts/vocabulary/application/queries/list-folders.query';
import type { FolderTopicResponseDto } from '../../src/contexts/vocabulary/application/responses/folder-topic.response.dto';
import type {
  FolderFlashcardsResponseDto,
  FolderResponseDto,
} from '../../src/contexts/vocabulary/application/responses/folder.response.dto';
import type { StudyQueueResponseDto } from '../../src/contexts/vocabulary/application/responses/study-queue.response.dto';
import type { VocabularyOverviewResponseDto } from '../../src/contexts/vocabulary/application/responses/vocabulary-overview.response.dto';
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
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { MemoryStateEntity } from '../../src/contexts/vocabulary/infrastructure/entities/memory-state.entity';
import { ReviewLogEntity } from '../../src/contexts/vocabulary/infrastructure/entities/review-log.entity';
import { TopicEntity } from '../../src/contexts/vocabulary/infrastructure/entities/topic.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { VocabularyModule } from '../../src/contexts/vocabulary/vocabulary.module';
import { SharedCqrsModule } from '../../src/shared/application/cqrs/shared-cqrs.module';
import { addDays, startOfDayInZone, toDayInZone } from '../../src/shared/utils';
import { createTestDatabase, TestDatabase } from './support/test-database';
import { testConfigModule } from '../support/test-config.module';

const ZONE = 'Asia/Ho_Chi_Minh';
const HOUR = 60 * 60 * 1000;

describe('Study lists on Postgres', () => {
  let database: TestDatabase;
  let module: TestingModule;
  let dataSource: DataSource;
  let queryBus: QueryBus;
  let userId: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    module = await Test.createTestingModule({
      imports: [
        testConfigModule(),
        TypeOrmModule.forRoot({
          type: 'postgres',
          url: database.url,
          autoLoadEntities: true,
          synchronize: false,
        }),
        SharedCqrsModule,
        VocabularyModule,
      ],
    }).compile();
    await module.init();
    dataSource = module.get(DataSource);
    queryBus = module.get(QueryBus);
  });

  afterAll(async () => {
    await module?.close();
    await database?.drop();
  });

  beforeEach(async () => {
    userId = randomUUID();
    await dataSource.query('TRUNCATE vocab_folders, vocab_words CASCADE');
    await dataSource.query(
      'INSERT INTO iam_users (id, email, "timeZone") VALUES ($1, $2, $3)',
      [userId, `${userId}@example.com`, ZONE],
    );
  });

  const addFolder = (change: Partial<FolderEntity> = {}) =>
    dataSource
      .getRepository(FolderEntity)
      .save({ name: { en: 'Mine' }, authorId: userId, ...change });
  const addWord = async (
    term: string,
    ...cards: Array<Pick<FlashcardEntity, 'folderId'> & { topicId?: string }>
  ): Promise<string> => {
    const { id: wordId } = await dataSource
      .getRepository(WordEntity)
      .save({ term });
    await dataSource
      .getRepository(FlashcardEntity)
      .save(cards.map((card) => ({ ...card, wordId })));
    return wordId;
  };
  const remember = (wordId: string, state: Partial<MemoryState>) =>
    dataSource.getRepository(MemoryStateEntity).insert({
      ...NEW_MEMORY_STATE,
      stage: MemoryStage.REVIEW,
      stability: 5,
      stabilityFast: 5,
      difficulty: 5,
      reps: 1,
      lastReviewedAt: new Date(Date.now() - 24 * HOUR),
      ...state,
      userId,
      wordId,
      origin: MemoryOrigin.REVIEW,
      configId: MEMORY_SCHEDULER_CONFIG.id,
    });

  const listFolders = () =>
    queryBus.execute<ListFoldersQuery, FolderResponseDto[]>(
      new ListFoldersQuery(userId),
    );
  const getFolder = (id: string) =>
    queryBus.execute<GetFolderByIdQuery, FolderResponseDto>(
      new GetFolderByIdQuery(id, userId),
    );
  const listTopics = (id: string) =>
    queryBus.execute<ListFolderTopicsQuery, FolderTopicResponseDto[]>(
      new ListFolderTopicsQuery(id, userId),
    );
  const listWords = async (id: string, topic?: string) =>
    (
      await queryBus.execute<
        ListFolderFlashcardsQuery,
        FolderFlashcardsResponseDto
      >(new ListFolderFlashcardsQuery(id, userId, topic, 1, 500))
    ).items;
  const getOverview = () =>
    queryBus.execute<GetVocabularyOverviewQuery, VocabularyOverviewResponseDto>(
      new GetVocabularyOverviewQuery(userId),
    );
  const getQueue = (mode: StudyMode, folderId?: string, topic?: string) =>
    queryBus.execute<GetStudyQueueQuery, StudyQueueResponseDto>(
      new GetStudyQueueQuery(
        { userId, folderId, topic },
        mode,
        200,
        undefined,
        true,
      ),
    );

  it('should count the same learned and due words everywhere, and a word of two folders once', async () => {
    const { id: folderId } = await addFolder();
    const other = await addFolder({ name: { en: 'Other' } });
    const foreignUserId = randomUUID();
    await dataSource.query(
      'INSERT INTO iam_users (id, email) VALUES ($1, $2)',
      [foreignUserId, `${foreignUserId}@example.com`],
    );
    const foreign = await addFolder({ authorId: foreignUserId });
    const topic = await dataSource
      .getRepository(TopicEntity)
      .save({ folderId, name: { en: 'Topic' } });
    const card = { folderId, topicId: topic.id };
    const now = new Date();
    const endOfDay = startOfDayInZone(addDays(toDayInZone(now, ZONE), 1), ZONE);
    const lastMoment = new Date(endOfDay.getTime() - 1);

    await addWord('unseen', card);
    await remember(await addWord('due today', card, { folderId: other.id }), {
      level: 2,
      intervalDays: 1,
      dueAt: lastMoment,
    });
    await remember(await addWord('due tomorrow', card), {
      level: 3,
      intervalDays: 3,
      dueAt: endOfDay,
    });
    await remember(await addWord('learning, due', card), {
      stage: MemoryStage.LEARNING,
      intervalDays: 0.01,
      dueAt: new Date(now.getTime() - 1000),
    });
    await remember(await addWord('relearning, later', card), {
      stage: MemoryStage.RELEARNING,
      level: 1,
      intervalDays: 0.01,
      dueAt: new Date(now.getTime() + 600_000),
    });
    await remember(await addWord('hidden', { folderId: foreign.id }), {
      level: 5,
      intervalDays: 30,
      dueAt: now,
    });

    const counts = { flashcardCount: 5, learnedCount: 3, dueCount: 2 };
    const folders = await listFolders();
    expect(folders.find(({ id }) => id === folderId)).toMatchObject(counts);
    expect(folders.find(({ id }) => id === other.id)).toMatchObject({
      flashcardCount: 1,
      learnedCount: 1,
      dueCount: 1,
    });
    expect(folders).toHaveLength(2);
    expect(await getFolder(folderId)).toMatchObject(counts);
    expect(await listTopics(folderId)).toMatchObject([
      { count: 5, learnedCount: 3, dueCount: 2 },
    ]);
    const words = await listWords(folderId);
    expect(
      words
        .filter(({ memory }) => memory.isDue)
        .map(({ term }) => term)
        .sort(),
    ).toEqual(['due today', 'learning, due']);
    expect((await getQueue(StudyMode.REVIEW)).summary.dueCount).toBe(2);
    expect(await getOverview()).toMatchObject({
      totalLearnedWords: 3,
      dueCount: 2,
      memoryLevels: [1, 1, 1, 0, 0].map((count, index) => ({
        level: index + 1,
        count,
      })),
      frequentlyMissedWords: [],
    });
  });

  it('should show the memory of each word, and level 0 for new and reset words', async () => {
    const { id: folderId } = await addFolder();
    await addWord('new', { folderId });
    await remember(await addWord('reset', { folderId }), {
      ...NEW_MEMORY_STATE,
    });
    const dueAt = new Date(Date.now() + 72 * HOUR);
    await remember(await addWord('known', { folderId }), {
      level: 4,
      intervalDays: 7.5,
      dueAt,
    });

    const words = await listWords(folderId);

    const memoryOf = (term: string) =>
      words.find((word) => word.term === term)?.memory;
    const untouched = {
      stage: 'NEW',
      level: 0,
      isDue: false,
      dueAt: null,
      lastReviewedAt: null,
      intervalDays: null,
      recallPercent: null,
    };
    expect(memoryOf('new')).toEqual(untouched);
    expect(memoryOf('reset')).toEqual(untouched);
    expect(memoryOf('known')).toMatchObject({
      stage: 'REVIEW',
      level: 4,
      isDue: false,
      dueAt,
      intervalDays: 7.5,
    });
    expect(memoryOf('known')?.recallPercent).toBeGreaterThan(80);
    expect(
      (await getQueue(StudyMode.NEW)).items.map(({ term }) => term).sort(),
    ).toEqual(['new', 'reset']);
  });

  it('should list the words missed most often (AC-122, AC-123)', async () => {
    const { id: folderId } = await addFolder();
    const foreignUserId = randomUUID();
    await dataSource.query(
      'INSERT INTO iam_users (id, email) VALUES ($1, $2)',
      [foreignUserId, `${foreignUserId}@example.com`],
    );
    const foreign = await addFolder({ authorId: foreignUserId });
    const { AGAIN, GOOD } = MemoryRating;
    const answer = (
      wordId: string,
      ratings: MemoryRating[],
      change: Partial<ReviewLogEntity> = {},
    ) =>
      dataSource.getRepository(ReviewLogEntity).save(
        ratings.map((rating) => ({
          id: randomUUID(),
          userId,
          wordId,
          kind: ReviewKind.SELF_RATING,
          evidence: {
            kind: ReviewKind.SELF_RATING as const,
            rating,
            answerMs: null,
          },
          rating,
          reviewedAt: new Date(),
          receivedAt: new Date(),
          localDate: '2026-01-01',
          timeZone: ZONE,
          stateBefore: null,
          stateAfter: NEW_MEMORY_STATE,
          status: ReviewStatus.ACTIVE,
          configId: MEMORY_SCHEDULER_CONFIG.id,
          ...change,
        })),
      );
    const never = await addWord('never missed', { folderId });
    await answer(never, [GOOD, GOOD]);
    await answer(never, [AGAIN], { status: ReviewStatus.UNDONE });
    await answer(never, [AGAIN], { status: ReviewStatus.RESET });
    await answer(never, [AGAIN], { kind: ReviewKind.INTRO });

    expect((await getOverview()).frequentlyMissedWords).toEqual([]);

    const quarter = await addWord('quarter', { folderId });
    await answer(quarter, [AGAIN, GOOD, GOOD, GOOD]);
    await answer(quarter, [AGAIN], { kind: ReviewKind.INTRO });
    await answer(await addWord('one of two', { folderId }), [AGAIN, GOOD]);
    await answer(await addWord('two of four', { folderId }), [
      AGAIN,
      AGAIN,
      GOOD,
      GOOD,
    ]);
    await answer(await addWord('hidden', { folderId: foreign.id }), [AGAIN]);

    const listed = async () =>
      (await getOverview()).frequentlyMissedWords.map(({ term, errorRate }) => [
        term,
        errorRate,
      ]);
    expect(await listed()).toEqual([
      ['two of four', 50],
      ['one of two', 50],
      ['quarter', 25],
    ]);

    await answer(await addWord('always', { folderId }), [AGAIN]);
    expect(await listed()).toEqual([
      ['always', 100],
      ['two of four', 50],
      ['one of two', 50],
    ]);
  });

  it('should filter by topic ID or name even behind 500 earlier cards', async () => {
    const folder = await addFolder({ name: { en: 'Big' } });
    const [travel, food] = await dataSource.getRepository(TopicEntity).save([
      { folderId: folder.id, name: { en: 'Travel', vi: 'Du lịch' } },
      { folderId: folder.id, name: { en: 'Food', vi: 'Món ăn' } },
    ]);
    const words = await dataSource
      .getRepository(WordEntity)
      .save(
        Array.from({ length: 510 }, (_, index) => ({ term: `big${index}` })),
      );
    await dataSource.getRepository(FlashcardEntity).save(
      words.map((word, index) => ({
        folderId: folder.id,
        wordId: word.id,
        topicId: index < 505 ? travel.id : food.id,
      })),
    );
    for (const { id } of words.slice(505, 507)) {
      await remember(id, {
        level: 1,
        intervalDays: 1,
        dueAt: new Date('2026-01-01'),
      });
    }
    const terms = (items: { term: string }[]) =>
      items.map(({ term }) => term).sort();
    const named = (...indexes: number[]) => indexes.map((i) => `big${i}`);

    for (const topic of [food.id, 'Food', 'Món ăn']) {
      const due = await getQueue(StudyMode.REVIEW, folder.id, topic);
      const unseen = await getQueue(StudyMode.NEW, folder.id, topic);
      expect(terms(due.items)).toEqual(named(505, 506));
      expect(terms(unseen.items)).toEqual(named(507, 508, 509));
      expect(terms(await listWords(folder.id, topic))).toEqual(
        named(505, 506, 507, 508, 509),
      );
    }
    expect(await listWords(folder.id)).toHaveLength(500);
    expect(await listWords(folder.id, 'Unknown')).toEqual([]);
    expect(await listWords(folder.id, randomUUID())).toEqual([]);
  });

  it('should show the new topic name everywhere after a rename', async () => {
    const topics = dataSource.getRepository(TopicEntity);
    const folder = await addFolder();
    const topic = await topics.save({
      folderId: folder.id,
      name: { en: 'Old', vi: 'Cũ' },
      imageUrl: 'topic.png',
    });
    await addWord('renamed', { folderId: folder.id, topicId: topic.id });
    await addWord('untitled', { folderId: folder.id });
    const name = { en: 'New', vi: 'Mới' };

    await topics.update(topic.id, { name });

    const listCards = async (filter?: string) =>
      (await listWords(folder.id, filter)).map((item) => ({
        term: item.term,
        topic: item.topic,
        topicImageUrl: item.topicImageUrl,
      }));
    const card = { term: 'renamed', topic: name, topicImageUrl: 'topic.png' };
    expect(await listCards('New')).toEqual([card]);
    expect(await listCards('Mới')).toEqual([card]);
    expect(await listCards('Old')).toEqual([]);
    const all = await listCards();
    expect(all).toHaveLength(2);
    expect(all).toContainEqual(card);
    expect(all).toContainEqual({
      term: 'untitled',
      topic: null,
      topicImageUrl: null,
    });
    const [listed] = await listTopics(folder.id);
    expect(listed.name).toEqual(name);
  });
});
