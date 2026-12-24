import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { TopicEntity } from '../../src/contexts/vocabulary/infrastructure/entities/topic.entity';
import { UserProgressEntity } from '../../src/contexts/vocabulary/infrastructure/entities/user-progress.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { UserProgressRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/user-progress.repository';
import { VocabularyQueryRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/vocabulary-query.repository';
import { createTestDatabase, TestDatabase } from './support/test-database';

const HOUR = 60 * 60 * 1000;

describe('Study lists on Postgres', () => {
  const userId = randomUUID();
  let database: TestDatabase;
  let dataSource: DataSource;
  let queries: VocabularyQueryRepository;
  let folderId: string;
  let cards: Record<string, string>;

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
      entities: ['src/contexts/*/infrastructure/entities/*.entity.ts'],
    }).initialize();
    queries = new VocabularyQueryRepository(
      dataSource.getRepository(FolderEntity),
      dataSource.getRepository(UserProgressEntity),
      dataSource.getRepository(FlashcardEntity),
      dataSource.getRepository(TopicEntity),
    );
    await createCards();
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  const createCards = async (): Promise<void> => {
    const folder = await dataSource
      .getRepository(FolderEntity)
      .save({ name: { en: 'Mine' }, authorId: userId });
    folderId = folder.id;
    const terms = ['unseen', 'learning', 'overdue', 'later', 'missed'];
    const words = await dataSource
      .getRepository(WordEntity)
      .save(terms.map((term) => ({ term })));
    const saved = await dataSource
      .getRepository(FlashcardEntity)
      .save(words.map((word) => ({ folderId, wordId: word.id })));
    cards = Object.fromEntries(terms.map((term, i) => [term, saved[i].id]));

    const past = new Date(Date.now() - HOUR);
    const future = new Date(Date.now() + HOUR);
    await dataSource.getRepository(UserProgressEntity).save([
      { userId, flashcardId: cards.learning, learningStep: 5 },
      { userId, flashcardId: cards.overdue, level: 2, nextReviewAt: past },
      { userId, flashcardId: cards.later, level: 1, nextReviewAt: future },
      { userId, flashcardId: cards.missed, level: 0, nextReviewAt: past },
    ]);
  };

  const listTerms = async (includeNew: boolean, limit = 20) => {
    const words = await queries.findDueWords(
      userId,
      folderId,
      1,
      limit,
      includeNew,
    );
    return words.map((word) => word.term);
  };

  it('should offer unfinished new words first, then unseen words, then due words', async () => {
    const terms = await listTerms(true);

    expect(terms.slice(0, 2).sort()).toEqual(['learning', 'missed']);
    expect(terms.slice(2)).toEqual(['unseen', 'overdue']);
    expect((await listTerms(true, 2)).sort()).toEqual(['learning', 'missed']);
  });

  it('should keep the learning step of an unfinished word', async () => {
    const words = await queries.findDueWords(userId, folderId, 1, 20, true);

    expect(words.find((word) => word.term === 'learning')).toMatchObject({
      learningStep: 5,
      isWilted: false,
    });
  });

  it('should count the same due and learned words in every query', async () => {
    const due = await listTerms(false);
    const [folder] = await queries.findFoldersByUserId(userId);
    const detail = await queries.findFolderByIdAndUserId(folderId, userId);
    const overview = await queries.getOverview(userId);
    const words = await queries.findFlashcardsByFolderAndTopic(
      folderId,
      userId,
      undefined,
      1,
      20,
    );

    expect([...due].sort()).toEqual(['missed', 'overdue']);
    expect([folder.dueCount, detail?.dueCount, overview.dueCount]).toEqual([
      2, 2, 2,
    ]);
    expect(
      words.items.filter((word) => word.isWilted).map((word) => word.term),
    ).toEqual(expect.arrayContaining(due));
    expect(words.items.filter((word) => word.isWilted)).toHaveLength(2);
    expect([
      folder.learnedCount,
      detail?.learnedCount,
      overview.totalLearnedWords,
    ]).toEqual([2, 2, 2]);
  });

  it('should filter by topic ID or name even behind 500 earlier cards', async () => {
    const folder = await dataSource
      .getRepository(FolderEntity)
      .save({ name: { en: 'Big' }, authorId: userId });
    const [travel, food] = await dataSource.getRepository(TopicEntity).save([
      { folderId: folder.id, name: { en: 'Travel', vi: 'Du lịch' } },
      { folderId: folder.id, name: { en: 'Food', vi: 'Món ăn' } },
    ]);
    const words = await dataSource
      .getRepository(WordEntity)
      .save(
        Array.from({ length: 510 }, (_, index) => ({ term: `big${index}` })),
      );
    const saved = await dataSource.getRepository(FlashcardEntity).save(
      words.map((word, index) => ({
        folderId: folder.id,
        wordId: word.id,
        topicId: index < 505 ? travel.id : food.id,
      })),
    );
    await dataSource.getRepository(UserProgressEntity).save(
      saved.slice(0, 507).map((card) => ({
        userId,
        flashcardId: card.id,
        level: 1,
        nextReviewAt: new Date(Date.now() - HOUR),
      })),
    );
    const list = async (includeNew: boolean, topic?: string) => {
      const items = await queries.findDueWords(
        userId,
        folder.id,
        1,
        500,
        includeNew,
        topic,
      );
      return items.map((item) => item.term).sort();
    };

    for (const topic of [food.id, 'Food', 'Món ăn']) {
      expect(await list(false, topic)).toEqual(['big505', 'big506']);
      expect(await list(true, topic)).toEqual(
        [505, 506, 507, 508, 509].map((index) => `big${index}`),
      );
    }
    expect(await list(true)).toHaveLength(500);
    expect(await list(true, 'Unknown')).toEqual([]);
    expect(await list(true, randomUUID())).toEqual([]);
  });

  it('should show the new topic name everywhere after a rename', async () => {
    const topics = dataSource.getRepository(TopicEntity);
    const folder = await dataSource
      .getRepository(FolderEntity)
      .save({ name: { en: 'Renamed' }, authorId: userId });
    const topic = await topics.save({
      folderId: folder.id,
      name: { en: 'Old', vi: 'Cũ' },
      imageUrl: 'topic.png',
    });
    const [inTopic, withoutTopic] = await dataSource
      .getRepository(WordEntity)
      .save([{ term: 'renamed' }, { term: 'untitled' }]);
    await dataSource.getRepository(FlashcardEntity).save([
      { folderId: folder.id, wordId: inTopic.id, topicId: topic.id },
      { folderId: folder.id, wordId: withoutTopic.id },
    ]);
    const name = { en: 'New', vi: 'Mới' };

    await topics.update(topic.id, { name });

    const listCards = async (filter?: string) => {
      const { items } = await queries.findFlashcardsByFolderAndTopic(
        folder.id,
        userId,
        filter,
        1,
        20,
      );
      return items.map((item) => ({
        term: item.term,
        topic: item.topic,
        topicImageUrl: item.topicImageUrl,
      }));
    };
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
    const [listed] = await queries.findFolderTopics(folder.id, userId);
    expect(listed.name).toEqual(name);
  });

  it('should offer a reset word again as a new word', async () => {
    await new UserProgressRepository(
      dataSource.getRepository(UserProgressEntity),
    ).updateMany(userId, [cards.later], (progress) =>
      progress.resetToUnlearned(),
    );

    expect(await listTerms(true)).toContain('later');
    expect(await listTerms(false)).not.toContain('later');
  });
});
