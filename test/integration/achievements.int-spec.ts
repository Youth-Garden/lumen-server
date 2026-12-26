import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { UserEntity } from '../../src/contexts/iam/infrastructure/entities/user.entity';
import { GetLeaderboardHandler } from '../../src/contexts/progress/application/queries/get-leaderboard.handler';
import { GetLeaderboardQuery } from '../../src/contexts/progress/application/queries/get-leaderboard.query';
import { GetRecentActivitiesHandler } from '../../src/contexts/progress/application/queries/get-recent-activities.handler';
import { GetRecentActivitiesQuery } from '../../src/contexts/progress/application/queries/get-recent-activities.query';
import { Activity } from '../../src/contexts/progress/domain/entities/activity.entity';
import {
  ActivityType,
  LeaderboardPeriodEnum,
} from '../../src/contexts/progress/domain/enums/progress.enum';
import { ActivityEntity } from '../../src/contexts/progress/infrastructure/entities/activity.entity';
import { LearningProfileEntity } from '../../src/contexts/progress/infrastructure/entities/learning-profile.entity';
import { ActivityRepository } from '../../src/contexts/progress/infrastructure/repositories/activity.repository';
import { LeaderboardRepository } from '../../src/contexts/progress/infrastructure/repositories/leaderboard.repository';
import { LearningProfileRepository } from '../../src/contexts/progress/infrastructure/repositories/learning-profile.repository';
import { startOfServerWeek, toDayInZone } from '../../src/shared/utils';
import { createTestDatabase, TestDatabase } from './support/test-database';

const TIME_ZONE = 'Asia/Ho_Chi_Minh';

describe('Achievements on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;
  let profiles: LearningProfileRepository;
  let activities: ActivityRepository;
  let leaderboard: GetLeaderboardHandler;

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
      entities: ['src/contexts/*/infrastructure/entities/*.entity.ts'],
    }).initialize();
    profiles = new LearningProfileRepository(
      dataSource.getRepository(LearningProfileEntity),
    );
    activities = new ActivityRepository(
      dataSource.getRepository(ActivityEntity),
    );
    leaderboard = new GetLeaderboardHandler(
      new LeaderboardRepository(dataSource),
    );
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  beforeEach(() =>
    dataSource.query(
      'TRUNCATE iam_users, learning_profiles, activities CASCADE',
    ),
  );

  const createUser = async (fullName: string | null): Promise<string> => {
    const id = randomUUID();
    await dataSource
      .getRepository(UserEntity)
      .insert({ id, email: `${id}@example.com`, fullName });
    return id;
  };

  const activity = (
    userId: string,
    xp: number,
    timestamp: Date,
    type: string = ActivityType.FLASHCARD_REVIEWED,
  ) =>
    Activity.create(
      randomUUID(),
      userId,
      type,
      'title',
      '',
      xp,
      1,
      timestamp,
      toDayInZone(timestamp, TIME_ZONE),
    );

  const rankings = (
    userId: string,
    period: LeaderboardPeriodEnum,
    page = 1,
    limit = 20,
  ) =>
    leaderboard.execute(new GetLeaderboardQuery(userId, period, page, limit));

  const PERIODS = Object.values(LeaderboardPeriodEnum);

  it.each(PERIODS)(
    'should share a rank on equal XP and page without gaps (%s)',
    async (period) => {
      const ids = await Promise.all([
        createUser('Mai'),
        createUser(null),
        createUser('An'),
      ]);
      const idle = await createUser('Idle');
      const now = new Date();
      await profiles.recordActivities(ids[0], [activity(ids[0], 50, now)]);
      await profiles.recordActivities(ids[1], [activity(ids[1], 50, now)]);
      await profiles.recordActivities(ids[2], [activity(ids[2], 30, now)]);
      await profiles.recordActivities(idle, [activity(idle, 0, now)]);

      const all = await rankings(ids[2], period);
      const paged = await Promise.all(
        [1, 2, 3, 4].map((page) => rankings(ids[2], period, page, 1)),
      );

      expect(all.items.map(({ rank, xp }) => [rank, xp])).toEqual([
        [1, 50],
        [1, 50],
        [3, 30],
      ]);
      expect(all.items.map((item) => item.userId)).toEqual([
        ...ids.slice(0, 2).sort(),
        ids[2],
      ]);
      expect(paged.flatMap((page) => page.items)).toEqual(all.items);
      expect(paged[3].meta).toEqual({
        currentPage: 4,
        perPage: 1,
        totalItems: 3,
        totalPages: 3,
      });
      expect(paged.map((page) => page.currentUser)).toEqual(
        Array.from({ length: 4 }, () => ({ rank: 3, xp: 30 })),
      );
      expect(all.items.find((item) => item.userId === ids[1])).toEqual({
        rank: 1,
        userId: ids[1],
        fullName: null,
        avatarUrl: null,
        xp: 50,
        isCurrentUser: false,
      });
      expect((await rankings(idle, period)).currentUser).toEqual({
        rank: null,
        xp: 0,
      });
    },
  );

  it('should start the week on Monday at midnight', async () => {
    const userId = await createUser('Mai');
    const monday = startOfServerWeek(new Date());
    const sundayNight = new Date(monday.getTime() - 60_000);
    await profiles.recordActivities(userId, [
      activity(userId, 5, sundayNight),
      activity(userId, 7, monday),
    ]);

    const weekly = await rankings(userId, LeaderboardPeriodEnum.WEEKLY);
    const allTime = await rankings(userId, LeaderboardPeriodEnum.ALL_TIME);

    expect(weekly.currentUser.xp).toBe(7);
    expect(allTime.currentUser.xp).toBe(12);
  });

  it('should keep earned XP and ranks after buying a freeze', async () => {
    const buyer = await createUser('Buyer');
    const other = await createUser('Other');
    const now = new Date();
    await Promise.all([
      profiles.recordActivities(buyer, [activity(buyer, 300, now)]),
      profiles.recordActivities(buyer, [activity(buyer, 300, now)]),
      profiles.recordActivities(other, [activity(other, 550, now)]),
    ]);

    await profiles.update(buyer, (profile) => profile.buyStreakFreeze());

    const profile = await profiles.findByUserId(buyer);
    expect([profile?.points, profile?.totalXpEarned]).toEqual([100, 600]);
    for (const period of PERIODS) {
      expect((await rankings(buyer, period)).currentUser).toEqual({
        rank: 1,
        xp: 600,
      });
    }
  });

  it('should total activities by the day of the learner and type', async () => {
    const userId = await createUser('Mai');
    const evening = new Date('2026-03-10T16:59:00Z');
    const afterMidnight = new Date('2026-03-10T17:01:00Z');
    await profiles.recordActivities(userId, [
      ...Array.from({ length: 20 }, () => activity(userId, 1, evening)),
      activity(userId, 4, evening, ActivityType.DICTATION_COMPLETED),
      activity(userId, 1, afterMidnight),
      activity(userId, 9, afterMidnight, 'RETIRED_TYPE'),
    ]);
    const handler = new GetRecentActivitiesHandler(activities);
    const list = (page: number, limit: number) =>
      handler.execute(new GetRecentActivitiesQuery(userId, page, limit));

    const all = await list(1, 20);

    expect(all.items).toEqual([
      {
        date: '2026-03-11',
        type: 'flashcard_reviewed',
        count: 1,
        xpEarned: 1,
        durationMinutes: 1,
      },
      {
        date: '2026-03-10',
        type: 'dictation_completed',
        count: 1,
        xpEarned: 4,
        durationMinutes: 1,
      },
      {
        date: '2026-03-10',
        type: 'flashcard_reviewed',
        count: 20,
        xpEarned: 20,
        durationMinutes: 20,
      },
    ]);
    expect(all.meta.totalItems).toBe(3);
    const second = await list(2, 2);
    expect(second.items).toEqual([all.items[2]]);
    expect(second.meta.totalPages).toBe(2);
  });
});
