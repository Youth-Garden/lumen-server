import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { MemoryConversionEntity } from '../../src/contexts/vocabulary/infrastructure/entities/memory-conversion.entity';
import { MemoryOrigin } from '../../src/contexts/vocabulary/domain/memory/word-memory';
import { MemoryStateEntity } from '../../src/contexts/vocabulary/infrastructure/entities/memory-state.entity';
import { UserProgressEntity } from '../../src/contexts/vocabulary/infrastructure/entities/user-progress.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { MemoryStage } from '../../src/contexts/vocabulary/domain/memory/memory-state';
import { convertProgress } from '../../src/contexts/vocabulary/infrastructure/memory-conversion/convert-progress';
import { restoreLegacyProgress } from '../../src/contexts/vocabulary/infrastructure/memory-conversion/restore-legacy-progress';
import { createTestDatabase, TestDatabase } from './support/test-database';

const DAY = 24 * 60 * 60 * 1000;
const DUE = new Date('2026-05-06T07:08:09.123Z');
const LATER = new Date(DUE.getTime() + DAY);

describe('Memory conversion on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;
  let folderIds: string[];
  let userId: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
      entities: ['src/contexts/*/infrastructure/entities/*.entity.ts'],
    }).initialize();
    const folders = await dataSource
      .getRepository(FolderEntity)
      .save(
        ['One', 'Two'].map((en) => ({ name: { en }, authorId: randomUUID() })),
      );
    folderIds = folders.map(({ id }) => id);
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  beforeEach(async () => {
    userId = randomUUID();
    await dataSource.query(
      'TRUNCATE vocab_user_progress, vocab_memory_states, vocab_memory_conversions',
    );
  });

  const addWord = async (
    ...rows: Array<Partial<UserProgressEntity>>
  ): Promise<string> => {
    const word = await dataSource
      .getRepository(WordEntity)
      .save({ term: randomUUID() });
    for (const [index, row] of rows.entries()) {
      const card = await dataSource
        .getRepository(FlashcardEntity)
        .save({ folderId: folderIds[index], wordId: word.id });
      await dataSource
        .getRepository(UserProgressEntity)
        .save({ userId, ...row, flashcardId: card.id });
    }
    return word.id;
  };

  const findState = (wordId: string) =>
    dataSource.getRepository(MemoryStateEntity).findOneBy({ userId, wordId });

  const readProgress = () =>
    dataSource.query<Array<Record<string, unknown>>>(
      `SELECT progress.*, card."wordId" FROM vocab_user_progress progress
       JOIN vocab_flashcards card ON card.id = progress."flashcardId"
       ORDER BY progress.id`,
    );

  it.each([
    [1, 0.16, 2],
    [2, 1, 2],
    [3, 3, 4],
    [4, 7, 4],
    [5, 30, 6],
    [5, 89.9, 6],
    [5, 90, 7],
    [5, 180, 7],
    [2, 0.16, 2],
  ])(
    'should keep level %d with an interval of %d days',
    async (level, intervalDays, reps) => {
      const wordId = await addWord({ level, intervalDays, nextReviewAt: DUE });

      await convertProgress(dataSource, false);

      const state = await findState(wordId);
      expect(state).toMatchObject({
        stage: MemoryStage.REVIEW,
        level,
        intervalDays,
        reps,
        dueAt: DUE,
        lastReviewedAt: new Date(DUE.getTime() - intervalDays * DAY),
        origin: MemoryOrigin.LEGACY,
      });
      expect(state?.stability).toBeGreaterThan(0);
    },
  );

  it('should make a started word at level 0 due now and leave untouched words new', async () => {
    const started = await addWord({ level: 0, learningStep: 1 });
    const failed = await addWord({ level: 0, nextReviewAt: LATER });
    const untouched = await addWord({ level: 0 });
    const before = Date.now();

    const counts = await convertProgress(dataSource, false);

    for (const wordId of [started, failed]) {
      const state = await findState(wordId);
      expect(state).toMatchObject({
        stage: MemoryStage.LEARNING,
        level: 0,
        reps: 1,
      });
      expect(state?.dueAt?.getTime()).toBeGreaterThanOrEqual(before);
      expect(state?.dueAt?.getTime()).toBeLessThanOrEqual(Date.now());
    }
    expect(await findState(untouched)).toBeNull();
    expect(counts).toMatchObject({
      learners: 1,
      wordsByLevel: [2, 0, 0, 0, 0, 0],
      notStarted: 1,
    });
  });

  it('should keep the highest level, then the latest due time, across folders', async () => {
    const byLevel = await addWord(
      { level: 2, intervalDays: 1, nextReviewAt: LATER },
      { level: 4, intervalDays: 7, nextReviewAt: DUE },
    );
    const byDue = await addWord(
      { level: 3, intervalDays: 3, nextReviewAt: LATER },
      { level: 3, intervalDays: 3, nextReviewAt: DUE },
    );

    const counts = await convertProgress(dataSource, false);

    expect(await findState(byLevel)).toMatchObject({ level: 4, dueAt: DUE });
    expect(await findState(byDue)).toMatchObject({ level: 3, dueAt: LATER });
    expect(counts.mergedWords).toBe(2);
  });

  it('should write nothing on a dry run and report the same counts', async () => {
    await addWord({ level: 1, intervalDays: 0.16, nextReviewAt: DUE });
    await addWord({ level: 5, intervalDays: 30, nextReviewAt: DUE });

    const planned = await convertProgress(dataSource, true);

    expect(await dataSource.getRepository(MemoryStateEntity).count()).toBe(0);
    expect(await dataSource.getRepository(MemoryConversionEntity).count()).toBe(
      0,
    );
    expect(planned.wordsByLevel).toEqual([0, 1, 0, 0, 0, 1]);
    expect(await convertProgress(dataSource, false)).toEqual(planned);
  });

  it('should continue after an interruption and never overwrite a state', async () => {
    const converted = await addWord({
      level: 1,
      intervalDays: 0.16,
      nextReviewAt: DUE,
    });
    await convertProgress(dataSource, false);
    const states = dataSource.getRepository(MemoryStateEntity);
    await states.update({ userId, wordId: converted }, { level: 3 });
    const remaining = await addWord({
      level: 2,
      intervalDays: 1,
      nextReviewAt: DUE,
    });

    const second = await convertProgress(dataSource, false);
    await convertProgress(dataSource, false);

    expect(second).toMatchObject({
      wordsByLevel: [0, 0, 1, 0, 0, 0],
      alreadyConverted: 1,
    });
    expect(await findState(converted)).toMatchObject({ level: 3 });
    expect(await findState(remaining)).toMatchObject({ level: 2 });
    expect(await dataSource.getRepository(MemoryConversionEntity).count()).toBe(
      2,
    );
  });

  it('should restore only the words changed since the conversion', async () => {
    const old = { level: 2, intervalDays: 1, nextReviewAt: DUE };
    const untouched = await addWord(old);
    const reviewed = await addWord(old, { ...old, level: 1 });
    const reset = await addWord(old);
    await convertProgress(dataSource, false);
    const before = await readProgress();
    const states = dataSource.getRepository(MemoryStateEntity);
    await states.update(
      { userId, wordId: reviewed },
      {
        origin: MemoryOrigin.REVIEW,
        level: 5,
        intervalDays: 200,
        dueAt: LATER,
        lastReviewedAt: DUE,
      },
    );
    await states.update(
      { userId, wordId: reset },
      {
        stage: MemoryStage.NEW,
        level: 0,
        intervalDays: 0,
        dueAt: null,
        lastReviewedAt: null,
        resetAt: LATER,
      },
    );
    await states.save({
      ...(await states.findOneByOrFail({ userId, wordId: reviewed })),
      wordId: await addWord(),
    });
    const expected = { words: 3, rows: 3, wordsWithoutOldRow: 1 };

    expect(await restoreLegacyProgress(dataSource, true)).toEqual(expected);
    expect(await readProgress()).toEqual(before);
    expect(await restoreLegacyProgress(dataSource, false)).toEqual(expected);

    const after = await readProgress();
    const rowsOf = (rows: typeof after, wordId: string) =>
      rows.filter((row) => row.wordId === wordId);
    expect(rowsOf(after, untouched)).toEqual(rowsOf(before, untouched));
    expect(rowsOf(after, reviewed)).toHaveLength(2);
    for (const row of rowsOf(after, reviewed)) {
      expect(row).toMatchObject({
        level: 5,
        masteryScore: 100,
        intervalDays: 180,
        nextReviewAt: LATER,
      });
    }
    expect(rowsOf(after, reset)).toEqual([
      expect.objectContaining({
        level: 0,
        masteryScore: 0,
        learningStep: 0,
        nextReviewAt: null,
      }),
    ]);
  });
});
