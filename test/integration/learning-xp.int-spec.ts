import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { setTimeout as delay } from 'timers/promises';
import { DataSource } from 'typeorm';
import { BuyStreakFreezeCommand } from '../../src/contexts/progress/application/commands/buy-streak-freeze.command';
import { UpdateProgressSettingsCommand } from '../../src/contexts/progress/application/commands/update-progress-settings.command';
import { GetDashboardQuery } from '../../src/contexts/progress/application/queries/get-dashboard.query';
import { GetHeatmapQuery } from '../../src/contexts/progress/application/queries/get-heatmap.query';
import { ActivityEntity } from '../../src/contexts/progress/infrastructure/entities/activity.entity';
import { LearningProfileEntity } from '../../src/contexts/progress/infrastructure/entities/learning-profile.entity';
import { ProgressModule } from '../../src/contexts/progress/progress.module';
import { BatchReviewFlashcardsCommand } from '../../src/contexts/vocabulary/application/commands/batch-review-flashcards.command';
import { ReviewFlashcardCommand } from '../../src/contexts/vocabulary/application/commands/review-flashcard.command';
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { UserProgressEntity } from '../../src/contexts/vocabulary/infrastructure/entities/user-progress.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { VocabularyModule } from '../../src/contexts/vocabulary/vocabulary.module';
import { SharedCqrsModule } from '../../src/shared/application/cqrs/shared-cqrs.module';
import { toLocalDateString } from '../../src/shared/utils';
import { createTestDatabase, TestDatabase } from './support/test-database';

describe('Learning XP on Postgres', () => {
  let database: TestDatabase;
  let module: TestingModule;
  let dataSource: DataSource;
  let commandBus: CommandBus;
  let queryBus: QueryBus;
  let cardIds: string[];
  let userId: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    module = await Test.createTestingModule({
      imports: [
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
    cardIds = await createSystemCards(40);
  });

  afterAll(async () => {
    await module?.close();
    await database?.drop();
  });

  beforeEach(() => {
    userId = randomUUID();
  });

  const createSystemCards = async (count: number): Promise<string[]> => {
    const folder = await dataSource.getRepository(FolderEntity).save({
      name: { en: 'System' },
      authorId: randomUUID(),
      isSystem: true,
    });
    const words = await dataSource
      .getRepository(WordEntity)
      .save(
        Array.from({ length: count }, (_, index) => ({ term: `word${index}` })),
      );
    const cards = await dataSource
      .getRepository(FlashcardEntity)
      .save(words.map((word) => ({ folderId: folder.id, wordId: word.id })));
    return cards.map((card) => card.id);
  };

  const reviewBatch = (ids: string[], isResetToUnlearned = false) =>
    commandBus.execute(
      new BatchReviewFlashcardsCommand(
        ids.map((flashcardId) => ({
          flashcardId,
          isCorrect: true,
          isResetToUnlearned,
        })),
        userId,
      ),
    );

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
      reviewBatch(cardIds.slice(0, 20)),
      reviewBatch(cardIds.slice(20, 40)),
    ]);

    await waitForPoints(40);
    expect(await countActivities()).toBe(40);
  });

  it('should give the same XP for one batch and for single reviews', async () => {
    await Promise.all(
      cardIds
        .slice(0, 20)
        .map((id) =>
          commandBus.execute(
            new ReviewFlashcardCommand(
              id,
              true,
              undefined,
              undefined,
              undefined,
              userId,
            ),
          ),
        ),
    );

    await waitForPoints(20);
    expect(await countActivities()).toBe(20);
  });

  it('should keep both reviews when two batches contain the same new card', async () => {
    const ids = cardIds.slice(0, 5);

    await Promise.all([reviewBatch(ids), reviewBatch([...ids].reverse())]);

    const progresses = await dataSource
      .getRepository(UserProgressEntity)
      .findBy({ userId });
    expect(progresses.map((progress) => progress.learningStep)).toEqual([
      2, 2, 2, 2, 2,
    ]);
    await waitForPoints(10);
  });

  it('should not give XP for resetting a word', async () => {
    await reviewBatch(cardIds.slice(0, 2));
    await waitForPoints(2);

    await reviewBatch(cardIds.slice(0, 2), true);

    await delay(100);
    await waitForPoints(2);
    expect(await countActivities()).toBe(2);
  });

  it('should not lose XP while the dashboard, the goal and a purchase write the profile', async () => {
    await dataSource
      .getRepository(LearningProfileEntity)
      .save({ userId, totalPoints: 600, streak: 0 });

    await Promise.all([
      ...cardIds.slice(0, 10).map((id) => reviewBatch([id])),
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

  it('should show activity on the local day it happened', async () => {
    const lateEvening = new Date(2026, 2, 10, 23, 30);
    const earlyMorning = new Date(2026, 2, 11, 0, 30);
    await dataSource.getRepository(ActivityEntity).save(
      [lateEvening, earlyMorning, earlyMorning].map((timestamp) => ({
        userId,
        type: 'flashcard_reviewed',
        title: 'Reviewed Flashcard',
        description: '',
        xpEarned: 1,
        timestamp,
      })),
    );

    expect(await queryBus.execute(new GetHeatmapQuery(userId, 2026))).toEqual([
      { date: toLocalDateString(lateEvening), count: 1 },
      { date: toLocalDateString(earlyMorning), count: 2 },
    ]);
  });
});
