import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { setTimeout as delay } from 'timers/promises';
import { DataSource } from 'typeorm';
import { BuyStreakFreezeCommand } from '../../src/contexts/progress/application/commands/buy-streak-freeze.command';
import { UpdateProgressSettingsCommand } from '../../src/contexts/progress/application/commands/update-progress-settings.command';
import { GetDashboardQuery } from '../../src/contexts/progress/application/queries/get-dashboard.query';
import { GetRecentActivitiesQuery } from '../../src/contexts/progress/application/queries/get-recent-activities.query';
import { GetHeatmapQuery } from '../../src/contexts/progress/application/queries/get-heatmap.query';
import { ActivityEntity } from '../../src/contexts/progress/infrastructure/entities/activity.entity';
import { LearningProfileEntity } from '../../src/contexts/progress/infrastructure/entities/learning-profile.entity';
import { ProgressModule } from '../../src/contexts/progress/progress.module';
import { RecordReviewsCommand } from '../../src/contexts/vocabulary/application/commands/record-reviews.command';
import { ResetWordCommand } from '../../src/contexts/vocabulary/application/commands/reset-word.command';
import { UndoReviewCommand } from '../../src/contexts/vocabulary/application/commands/undo-review.command';
import { MemoryRating } from '../../src/contexts/vocabulary/domain/memory/memory-state';
import { ReviewKind } from '../../src/contexts/vocabulary/domain/memory/review';
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { ReviewLogEntity } from '../../src/contexts/vocabulary/infrastructure/entities/review-log.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { VocabularyModule } from '../../src/contexts/vocabulary/vocabulary.module';
import { SharedCqrsModule } from '../../src/shared/application/cqrs/shared-cqrs.module';
import { createTestDatabase, TestDatabase } from './support/test-database';
import { testConfigModule } from '../support/test-config.module';

describe('Learning XP on Postgres', () => {
  let database: TestDatabase;
  let module: TestingModule;
  let dataSource: DataSource;
  let commandBus: CommandBus;
  let queryBus: QueryBus;
  let wordIds: string[];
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
        ProgressModule,
      ],
    }).compile();
    await module.init();
    dataSource = module.get(DataSource);
    commandBus = module.get(CommandBus);
    queryBus = module.get(QueryBus);
    wordIds = await createSystemWords(40);
  });

  afterAll(async () => {
    await module?.close();
    await database?.drop();
  });

  beforeEach(async () => {
    userId = randomUUID();
    await dataSource.query(
      `INSERT INTO iam_users (id, email, created_at)
       VALUES ($1, $2, now() - interval '30 days')`,
      [userId, `${userId}@example.com`],
    );
  });

  const createSystemWords = async (count: number): Promise<string[]> => {
    const folder = await dataSource.getRepository(FolderEntity).save({
      name: { en: 'System' },
      authorId: null,
      isSystem: true,
    });
    const words = await dataSource
      .getRepository(WordEntity)
      .save(
        Array.from({ length: count }, (_, index) => ({ term: `word${index}` })),
      );
    await dataSource
      .getRepository(FlashcardEntity)
      .save(words.map((word) => ({ folderId: folder.id, wordId: word.id })));
    return words.map((word) => word.id);
  };

  const reviewBatch = async (
    ids: string[],
    reviewedAt = new Date(),
  ): Promise<string[]> => {
    const reviews = ids.map((wordId) => ({
      id: randomUUID(),
      wordId,
      reviewedAt,
      evidence: {
        kind: ReviewKind.SELF_RATING as const,
        rating: MemoryRating.GOOD,
        answerMs: null,
      },
    }));
    await commandBus.execute(
      new RecordReviewsCommand(userId, new Date(), reviews),
    );
    return reviews.map(({ id }) => id);
  };

  const findProfiles = () =>
    dataSource.getRepository(LearningProfileEntity).findBy({ userId });

  const countActivities = () =>
    dataSource.getRepository(ActivityEntity).countBy({ userId });

  const waitForPoints = async (expected: number): Promise<void> => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const [profile] = await findProfiles();
      if (profile?.totalPoints >= expected) break;
      await delay(20);
    }
    await delay(50);
    const profiles = await findProfiles();
    expect(profiles.map((profile) => profile.totalPoints)).toEqual([expected]);
  };

  it('should give a new user one profile and the XP of two concurrent batches', async () => {
    await Promise.all([
      reviewBatch(wordIds.slice(0, 20)),
      reviewBatch(wordIds.slice(20, 40)),
    ]);

    await waitForPoints(40);
    expect(await countActivities()).toBe(40);
  });

  it('should give the same XP for one batch and for single reviews', async () => {
    await Promise.all(wordIds.slice(0, 20).map((id) => reviewBatch([id])));

    await waitForPoints(20);
    expect(await countActivities()).toBe(20);
  });

  it('should keep both reviews but give 1 XP when two batches contain the same new word', async () => {
    const ids = wordIds.slice(0, 5);

    await Promise.all([reviewBatch(ids), reviewBatch([...ids].reverse())]);

    await waitForPoints(5);
    expect(await countActivities()).toBe(5);
    expect(
      await dataSource.getRepository(ReviewLogEntity).countBy({ userId }),
    ).toBe(10);
  });

  it('should show one row with different words per day (AC-171, AC-512)', async () => {
    const [first, second] = wordIds;
    const dayBefore = new Date(Date.now() - 24 * 60 * 60 * 1000);
    for (let count = 0; count < 3; count++) await reviewBatch([first]);
    await reviewBatch([second]);
    await reviewBatch([first], dayBefore);

    await waitForPoints(3);
    expect(
      await queryBus.execute(new GetRecentActivitiesQuery(userId, 1, 20)),
    ).toMatchObject({
      items: [
        { count: 2, xpEarned: 2, durationMinutes: 2 },
        { count: 1, xpEarned: 1, durationMinutes: 1 },
      ],
      meta: { totalItems: 2 },
    });
  });

  it('should give no activity for a review of 40 days ago (AC-536)', async () => {
    await dataSource.query(
      `UPDATE iam_users SET created_at = now() - interval '60 days' WHERE id = $1`,
      [userId],
    );

    await reviewBatch(
      wordIds.slice(0, 2),
      new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
    );

    await delay(200);
    expect(await countActivities()).toBe(0);
    expect(await findProfiles()).toEqual([]);
  });

  it('should give no XP for a reset, an undo or grading again that day', async () => {
    const [wordId] = wordIds;
    const [reviewId] = await reviewBatch([wordId]);
    await waitForPoints(1);

    await commandBus.execute(new UndoReviewCommand(userId, reviewId));
    await reviewBatch([wordId]);
    await commandBus.execute(new ResetWordCommand(userId, wordId));
    await reviewBatch([wordId]);

    await delay(100);
    await waitForPoints(1);
    expect(await countActivities()).toBe(1);
  });

  it('should not lose XP while the dashboard, the goal and a purchase write the profile', async () => {
    await dataSource
      .getRepository(LearningProfileEntity)
      .save({ userId, totalPoints: 600, streak: 0 });

    await Promise.all([
      ...wordIds.slice(0, 10).map((id) => reviewBatch([id])),
      queryBus.execute(new GetDashboardQuery(userId)),
      commandBus.execute(new UpdateProgressSettingsCommand(userId, 30)),
      commandBus.execute(new BuyStreakFreezeCommand(userId)),
      queryBus.execute(new GetDashboardQuery(userId)),
    ]);

    await waitForPoints(110);
    const [profile] = await findProfiles();
    expect(profile.dailyGoalMinutes).toBe(30);
  });

  it('should sell only one freeze when two purchases arrive with XP for one', async () => {
    await dataSource
      .getRepository(LearningProfileEntity)
      .save({ userId, totalPoints: 700 });
    const buy = () => commandBus.execute(new BuyStreakFreezeCommand(userId));

    const results = await Promise.allSettled([buy(), buy()]);

    expect(results.map((result) => result.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    const [profile] = await findProfiles();
    expect([profile.totalPoints, profile.streakFreezes]).toEqual([200, 1]);
  });

  it('should show activity on the stored day of the learner', async () => {
    await dataSource.getRepository(ActivityEntity).save(
      ['2026-03-10', '2026-03-11', '2026-03-11'].map((localDate) => ({
        userId,
        type: 'flashcard_reviewed',
        title: 'Reviewed Flashcard',
        description: '',
        xpEarned: 1,
        timestamp: new Date('2026-03-10T17:00:00Z'),
        localDate,
      })),
    );

    expect(await queryBus.execute(new GetHeatmapQuery(userId, 2026))).toEqual([
      { date: '2026-03-10', count: 1 },
      { date: '2026-03-11', count: 2 },
    ]);
  });
});
