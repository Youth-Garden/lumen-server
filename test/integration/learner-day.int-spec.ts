import { QueryBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { WordsStudiedListener } from '../../src/contexts/progress/application/event-handlers/words-studied.listener';
import { GetDashboardQuery } from '../../src/contexts/progress/application/queries/get-dashboard.query';
import { GetHeatmapQuery } from '../../src/contexts/progress/application/queries/get-heatmap.query';
import { GetLeaderboardQuery } from '../../src/contexts/progress/application/queries/get-leaderboard.query';
import { GetRecentActivitiesQuery } from '../../src/contexts/progress/application/queries/get-recent-activities.query';
import { ActivityListResponseDto } from '../../src/contexts/progress/application/responses/activity.response.dto';
import { DashboardResponseDto } from '../../src/contexts/progress/application/responses/dashboard.response.dto';
import { LeaderboardResponseDto } from '../../src/contexts/progress/application/responses/leaderboard.response.dto';
import { Activity } from '../../src/contexts/progress/domain/entities/activity.entity';
import {
  ActivityType,
  LeaderboardPeriodEnum,
} from '../../src/contexts/progress/domain/enums/progress.enum';
import { LEARNING_PROFILE_REPOSITORY } from '../../src/contexts/progress/domain/repositories/learning-profile.repository.interface';
import type { ILearningProfileRepository } from '../../src/contexts/progress/domain/repositories/learning-profile.repository.interface';
import { ProgressModule } from '../../src/contexts/progress/progress.module';
import { WordsStudiedEvent } from '../../src/shared/domain/events/words-studied.event';
import { LearnerCalendars } from '../../src/contexts/vocabulary/infrastructure/learner-calendars';
import { LEARNER_TIME_ZONE_REPOSITORY } from '../../src/shared/application/ports/learner-time-zone.repository';
import { LearnerTimeZoneModule } from '../../src/shared/infrastructure/learner-time-zone/learner-time-zone.module';
import { SharedCqrsModule } from '../../src/shared/application/cqrs/shared-cqrs.module';
import { readMigrationFiles } from '../../src/shared/infrastructure/database/migrations/migration-files';
import {
  addDays,
  startOfDayInZone,
  startOfServerWeek,
} from '../../src/shared/utils';
import { createTestDatabase, TestDatabase } from './support/test-database';

const HO_CHI_MINH = 'Asia/Ho_Chi_Minh';

describe('Days of the learner on Postgres', () => {
  let database: TestDatabase;
  let module: TestingModule;
  let dataSource: DataSource;
  let queryBus: QueryBus;
  let listener: WordsStudiedListener;
  let profiles: ILearningProfileRepository;
  let calendars: LearnerCalendars;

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
        ProgressModule,
        LearnerTimeZoneModule,
      ],
    }).compile();
    await module.init();
    dataSource = module.get(DataSource);
    queryBus = module.get(QueryBus);
    listener = module.get(WordsStudiedListener);
    profiles = module.get(LEARNING_PROFILE_REPOSITORY);
    calendars = new LearnerCalendars(
      dataSource,
      module.get(LEARNER_TIME_ZONE_REPOSITORY),
    );
  });

  afterEach(() => jest.useRealTimers());

  afterAll(async () => {
    await module?.close();
    await database?.drop();
  });

  // Postgres and Jest need the real timers, so only the date is replaced.
  const setNow = (now: Date | string) =>
    jest.useFakeTimers({
      now: new Date(now),
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
  const createUser = async (timeZone: string): Promise<string> => {
    const id = randomUUID();
    await dataSource.query(
      'INSERT INTO iam_users (id, email, "timeZone") VALUES ($1, $2, $3)',
      [id, `${id}@example.com`, timeZone],
    );
    return id;
  };
  const setTimeZone = (userId: string, timeZone: string) =>
    dataSource.query('UPDATE iam_users SET "timeZone" = $2 WHERE id = $1', [
      userId,
      timeZone,
    ]);
  const review = async (userId: string, now: Date | string) => {
    setNow(now);
    const studiedAt = new Date(now);
    const calendar = await calendars.findByUserId(userId);
    await listener.handle(
      new WordsStudiedEvent(userId, [
        {
          wordId: randomUUID(),
          studiedAt,
          localDate: calendar.toLocalDate(studiedAt),
        },
      ]),
    );
  };
  const heatmap = (userId: string) =>
    queryBus.execute<GetHeatmapQuery, { date: string; count: number }[]>(
      new GetHeatmapQuery(userId, 2026),
    );
  const dashboard = (userId: string) =>
    queryBus.execute<GetDashboardQuery, DashboardResponseDto>(
      new GetDashboardQuery(userId),
    );
  const activityDays = async (userId: string) => {
    const { items } = await queryBus.execute<
      GetRecentActivitiesQuery,
      ActivityListResponseDto
    >(new GetRecentActivitiesQuery(userId, 1, 20));
    return items.map(({ date }) => date);
  };

  it('should expose only migration-owned user foreign keys', async () => {
    const { upQueries } = await dataSource.driver.createSchemaBuilder().log();

    expect(
      upQueries
        .map(({ query }) => query)
        .filter((query) => /"(activities|learning_profiles)"/.test(query)),
    ).toEqual([
      'ALTER TABLE "learning_profiles" DROP CONSTRAINT "FK_learning_profiles_user"',
      'ALTER TABLE "activities" DROP CONSTRAINT "FK_activities_user"',
    ]);
  });

  it('should put 23:59 and 00:01 of the learner on two days (AC-173)', async () => {
    const userId = await createUser(HO_CHI_MINH);

    await review(userId, '2026-09-01T16:59:00Z');
    expect(await dashboard(userId)).toMatchObject({
      streak: 1,
      todayStudyMinutes: 1,
    });
    await review(userId, '2026-09-01T17:01:00Z');

    expect(await dashboard(userId)).toMatchObject({
      streak: 2,
      todayStudyMinutes: 1,
      lastActivityDate: new Date('2026-09-01T17:00:00Z'),
    });
    expect(await heatmap(userId)).toEqual([
      { date: '2026-09-01', count: 1 },
      { date: '2026-09-02', count: 1 },
    ]);
    expect(await activityDays(userId)).toEqual(['2026-09-02', '2026-09-01']);
  });

  it('should show the Monday of the learner and count last week on the leaderboard (AC-511)', async () => {
    const userId = await createUser('Pacific/Kiritimati');
    const monday = startOfServerWeek(new Date('2026-09-09T12:00:00Z'));

    await review(userId, new Date(monday.getTime() - 60_000));

    expect(await heatmap(userId)).toEqual([{ date: '2026-09-07', count: 1 }]);
    expect(await activityDays(userId)).toEqual(['2026-09-07']);
    const weeklyXp = async () =>
      (
        await queryBus.execute<GetLeaderboardQuery, LeaderboardResponseDto>(
          new GetLeaderboardQuery(userId, LeaderboardPeriodEnum.WEEKLY, 1, 20),
        )
      ).currentUser.xp;
    expect(await weeklyXp()).toBe(1);
    setNow(monday);
    expect(await weeklyXp()).toBe(0);
  });

  it('should keep past days and not count a day twice when the zone changes (AC-174)', async () => {
    const userId = await createUser(HO_CHI_MINH);
    await review(userId, '2026-09-01T23:00:00Z');

    await setTimeZone(userId, 'America/New_York');
    await review(userId, '2026-09-01T23:30:00Z');
    await review(userId, '2026-09-02T12:00:00Z');

    expect(await heatmap(userId)).toEqual([
      { date: '2026-09-01', count: 1 },
      { date: '2026-09-02', count: 2 },
    ]);
    expect((await dashboard(userId)).streak).toBe(2);
  });

  it.each([
    ['America/New_York', '2026-03-08'],
    ['America/New_York', '2026-11-01'],
    ['Africa/Cairo', '2026-04-24'],
  ])(
    'should count the days around a clock change in %s on %s once (AC-175)',
    async (timeZone, day) => {
      const userId = await createUser(timeZone);
      const days = [addDays(day, -1), day, addDays(day, 1)];

      for (const each of days) {
        const start = startOfDayInZone(each, timeZone).getTime();
        const end = startOfDayInZone(addDays(each, 1), timeZone).getTime();
        await review(userId, new Date(start));
        await review(userId, new Date(end - 1));
      }

      expect(await heatmap(userId)).toEqual(
        days.map((date) => ({ date, count: 2 })),
      );
      expect(await dashboard(userId)).toMatchObject({
        streak: 3,
        todayStudyMinutes: 2,
      });
    },
  );

  it.each([
    ['America/New_York', '2026-03-08', 23],
    ['America/New_York', '2026-11-01', 25],
    ['Africa/Cairo', '2026-04-24', 23],
    [HO_CHI_MINH, '2026-09-01', 24],
  ])(
    'should end the day in %s on %s after %d hours (AC-175)',
    async (timeZone, day, hours) => {
      const calendar = await calendars.findByUserId(await createUser(timeZone));
      const start = startOfDayInZone(day, timeZone);
      const last = new Date(start.getTime() + hours * 3_600_000 - 1);

      for (const now of [start, last]) {
        expect(calendar.toLocalDate(now)).toBe(day);
        expect(calendar.getStudyTime(now)).toEqual({
          now,
          endOfDay: new Date(last.getTime() + 1),
        });
      }
    },
  );

  it('should know when the account was created, and refuse a deleted one', async () => {
    const userId = await createUser(HO_CHI_MINH);

    const { accountCreatedAt } = await calendars.findByUserId(userId);

    expect(Math.abs(Date.now() - accountCreatedAt.getTime())).toBeLessThan(
      60_000,
    );
    await expect(calendars.findByUserId(randomUUID())).rejects.toMatchObject({
      httpStatus: 401,
    });
  });

  it('should restore the streak when the reviews of a missed day arrive late (AC-539)', async () => {
    const userId = await createUser(HO_CHI_MINH);
    const activity = (localDate: string) =>
      Activity.create(
        randomUUID(),
        userId,
        ActivityType.FLASHCARD_REVIEWED,
        'title',
        '',
        1,
        1,
        new Date(`${localDate}T05:00:00Z`),
        localDate,
      );
    const record = (...days: string[]) =>
      profiles.recordActivities(userId, days.map(activity));
    setNow('2026-09-12T06:00:00Z');
    await record(
      ...Array.from({ length: 10 }, (_, index) =>
        addDays('2026-09-10', -index),
      ),
    );
    await dataSource.query(
      `UPDATE learning_profiles
       SET "streakFreezes" = 0
       WHERE "userId" = $1`,
      [userId],
    );
    await record('2026-09-12');
    expect((await dashboard(userId)).streak).toBe(1);

    await record('2026-09-11', '2026-09-11');
    await record('2026-09-12');

    expect(await dashboard(userId)).toMatchObject({
      streak: 12,
      lastActivityDate: new Date('2026-09-11T17:00:00Z'),
      totalPoints: 14,
    });
  });

  it('should return the used freeze and raise streak by 1 when late reviews arrive for a frozen day (AC-540)', async () => {
    const userId = await createUser(HO_CHI_MINH);
    const activity = (localDate: string) =>
      Activity.create(
        randomUUID(),
        userId,
        ActivityType.FLASHCARD_REVIEWED,
        'title',
        '',
        1,
        1,
        new Date(`${localDate}T05:00:00Z`),
        localDate,
      );
    const record = (...days: string[]) =>
      profiles.recordActivities(userId, days.map(activity));
    setNow('2026-09-12T06:00:00Z');
    await record(
      ...Array.from({ length: 9 }, (_, index) => addDays('2026-09-10', -index)),
    );
    await dataSource.query(
      `UPDATE learning_profiles
       SET "streakFreezes" = 2
       WHERE "userId" = $1`,
      [userId],
    );
    await record('2026-09-12');
    expect(await dashboard(userId)).toMatchObject({
      streak: 10,
      streakFreezes: 2,
    });

    await record('2026-09-11');
    const afterReturn = await dashboard(userId);
    expect(afterReturn).toMatchObject({
      streak: 11,
      streakFreezes: 3,
      lastActivityDate: new Date('2026-09-11T17:00:00Z'),
    });

    await record('2026-09-11');
    expect(await dashboard(userId)).toMatchObject({
      streak: 11,
      streakFreezes: 3,
    });
  });

  it('should not change streak or freezes when late activity arrives for an already active day (AC-541)', async () => {
    const userId = await createUser(HO_CHI_MINH);
    const activity = (localDate: string) =>
      Activity.create(
        randomUUID(),
        userId,
        ActivityType.FLASHCARD_REVIEWED,
        'title',
        '',
        1,
        1,
        new Date(`${localDate}T05:00:00Z`),
        localDate,
      );
    const record = (...days: string[]) =>
      profiles.recordActivities(userId, days.map(activity));
    setNow('2026-09-12T06:00:00Z');
    await record(
      ...Array.from({ length: 5 }, (_, index) => addDays('2026-09-12', -index)),
    );
    await dataSource.query(
      `UPDATE learning_profiles
       SET "streakFreezes" = 3
       WHERE "userId" = $1`,
      [userId],
    );
    const before = await dashboard(userId);

    await record('2026-09-11');

    expect(await dashboard(userId)).toMatchObject({
      streak: before.streak,
      streakFreezes: 3,
      lastActivityDate: before.lastActivityDate,
    });
  });

  it('should keep the shown days when migration 0005 runs on old data (AC-178)', async () => {
    const files = await readMigrationFiles(
      path.join(__dirname, '../../migrations'),
    );
    const { sql } = files.find(({ name }) => name.startsWith('0005_'))!;
    const rollback = sql
      .split('\n')
      .filter((line) => line.startsWith('--   '))
      .map((line) => line.slice(5))
      .join('\n');
    const userId = await createUser(HO_CHI_MINH);
    await dataSource.query(rollback);
    await dataSource.query(
      `INSERT INTO activities ("userId", type, title, description, "xpEarned", "timestamp")
       SELECT $1, 'flashcard_reviewed', '', '', 1, moment::timestamp
       FROM unnest(ARRAY['2026-03-10 00:00', '2026-03-10 23:59:59.999', '2026-03-11 00:30']) moment`,
      [userId],
    );
    await dataSource.query(
      `INSERT INTO learning_profiles ("userId", streak, "lastActivityDate")
       VALUES ($1, 2, '2026-03-11 23:59:59')`,
      [userId],
    );

    await dataSource.query(sql);

    setNow('2026-03-11T10:00:00Z');
    expect(await heatmap(userId)).toEqual([
      { date: '2026-03-10', count: 2 },
      { date: '2026-03-11', count: 1 },
    ]);
    expect(await dashboard(userId)).toMatchObject({
      streak: 2,
      lastActivityDate: new Date('2026-03-10T17:00:00Z'),
    });
    const [user] = await dataSource.query<
      { timeZone: string; timeZoneMode: string }[]
    >('SELECT "timeZone", "timeZoneMode" FROM iam_users WHERE id = $1', [
      userId,
    ]);
    expect(user).toEqual({ timeZone: HO_CHI_MINH, timeZoneMode: 'AUTO' });
  });
});
