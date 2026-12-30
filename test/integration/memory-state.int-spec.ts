import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import {
  MemoryScheduler,
  toMemoryCardId,
} from '../../src/contexts/vocabulary/domain/memory/memory-scheduler';
import { MEMORY_SCHEDULER_CONFIG } from '../../src/contexts/vocabulary/domain/memory/memory-scheduler.config';
import {
  MemoryRating,
  MemoryState,
  NEW_MEMORY_STATE,
} from '../../src/contexts/vocabulary/domain/memory/memory-state';
import { MemoryOrigin } from '../../src/contexts/vocabulary/domain/memory/word-memory';
import { MemoryStateEntity } from '../../src/contexts/vocabulary/infrastructure/entities/memory-state.entity';
import { SchedulerConfigEntity } from '../../src/contexts/vocabulary/infrastructure/entities/scheduler-config.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { createTestDatabase, TestDatabase } from './support/test-database';

const RATINGS = [
  MemoryRating.AGAIN,
  MemoryRating.GOOD,
  MemoryRating.HARD,
  MemoryRating.GOOD,
  MemoryRating.EASY,
  MemoryRating.AGAIN,
  MemoryRating.GOOD,
  MemoryRating.GOOD,
];

describe('Memory states on Postgres', () => {
  const userId = randomUUID();
  let database: TestDatabase;
  let dataSource: DataSource;
  let scheduler: MemoryScheduler;

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
      entities: ['src/contexts/*/infrastructure/entities/*.entity.ts'],
    }).initialize();
    await dataSource.query(
      'INSERT INTO iam_users (id, email) VALUES ($1, $2)',
      [userId, `${userId}@example.com`],
    );
    scheduler = await MemoryScheduler.create();
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  it('should schedule the same way after saving and reading every state', async () => {
    const states = dataSource.getRepository(MemoryStateEntity);
    const words = await dataSource
      .getRepository(WordEntity)
      .save(Array.from({ length: 20 }, (_, i) => ({ term: `word${i}` })));

    for (const [offset, { id: wordId }] of words.entries()) {
      const cardId = toMemoryCardId(userId, wordId);
      let inMemory: MemoryState = NEW_MEMORY_STATE;
      let stored: MemoryState = NEW_MEMORY_STATE;
      let now = new Date('2026-03-01T01:02:03.456Z');

      for (const [step, rating] of RATINGS.entries()) {
        inMemory = scheduler.review(cardId, inMemory, rating, now);
        await states.save({
          ...scheduler.review(cardId, stored, rating, now),
          userId,
          wordId,
          origin: MemoryOrigin.REVIEW,
          configId: MEMORY_SCHEDULER_CONFIG.id,
        });
        stored = await states.findOneByOrFail({ userId, wordId });

        expect(stored).toMatchObject(inMemory);
        const due = inMemory.dueAt ?? now;
        now = new Date(due.getTime() + (offset - 5) * step * 60_001);
        now = new Date(Math.max(now.getTime(), due.getTime() - 60_000));
      }
    }
  });

  it('should store the settings used by the code', async () => {
    const { id, libraryVersion, settings } = MEMORY_SCHEDULER_CONFIG;

    expect(
      await dataSource.getRepository(SchedulerConfigEntity).findOneBy({ id }),
    ).toEqual({ id, libraryVersion, settings });
  });

  it('should delete the state together with its word', async () => {
    const words = dataSource.getRepository(WordEntity);
    const states = dataSource.getRepository(MemoryStateEntity);
    const { id: wordId } = await words.save({ term: 'temporary' });
    await states.insert({
      ...NEW_MEMORY_STATE,
      userId,
      wordId,
      origin: MemoryOrigin.REVIEW,
      configId: MEMORY_SCHEDULER_CONFIG.id,
    });

    await words.delete({ id: wordId });

    expect(await states.existsBy({ wordId })).toBe(false);
  });
});
