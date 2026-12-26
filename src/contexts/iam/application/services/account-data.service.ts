import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import type { Cache } from 'cache-manager';
import { randomInt } from 'crypto';
import { Readable } from 'stream';
import { DataSource } from 'typeorm';
import { HashingService } from '../../../../shared/application/services';
import { AppException } from '../../../../shared/domain/exceptions';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { RedisService } from '../../../../shared/infrastructure/redis/redis.service';
import { StoredFileRemover } from '../../../../shared/infrastructure/storage/stored-file-remover';
import { SystemRole } from '../../domain/enums/system-role.enum';
import { AccessEx } from '../../domain/exceptions/access.exception';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import { userProfileCacheKey } from '../queries/get-me.query';
import { IamEmailService } from './iam-email.service';

const DELETION_CODE_TTL_SECONDS = 600;
const MAX_DELETION_ATTEMPTS = 5;
const REVIEW_EXPORT_BATCH_SIZE = 1000;

const deletionCodeKey = (userId: string) => `delete_otp:${userId}`;
const deletionAttemptsKey = (userId: string) => `delete_otp_attempts:${userId}`;

interface AccountRow {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  avatarStorageKey: string | null;
  authProvider: string;
  providerId: string | null;
  timeZone: string;
  timeZoneMode: string;
  createdAt: Date;
}

const EXPORT_README: Record<string, string> = {
  account: 'Profile details, sign-in method, time zone, and role names.',
  settings: 'Daily goal history and FSRS daily study limits.',
  sessions: 'Active signed-in devices (tokens are never included).',
  folders: 'Your private vocabulary folders, topics, and saved words.',
  memory: 'Current spaced-repetition memory state per word.',
  reviews: 'Full history of your recorded word reviews.',
  progress: 'Streak, XP, badges, freezes, and recent activities.',
  dictation: 'Your recorded dictation exercise attempts.',
  notifications: 'Your in-app notifications.',
  reports: 'Your submitted word error reports.',
  excluded:
    'Access/refresh tokens, OTP codes, avatar storage keys, lock details, and internal audit logs are never included.',
};

@Injectable()
export class AccountDataService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly redisService: RedisService,
    private readonly hashingService: HashingService,
    private readonly iamEmailService: IamEmailService,
    private readonly storedFileRemover: StoredFileRemover,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  async createExportStream(userId: string): Promise<{
    filename: string;
    stream: Readable;
  }> {
    const account = await this.findAccountOrThrow(userId);
    const [
      roles,
      studySettings,
      goalHistory,
      sessions,
      folders,
      memory,
      profile,
      activities,
      dictation,
      notifications,
      reminderSettings,
    ] = await Promise.all([
      this.dataSource.query<Array<{ code: string; name: unknown }>>(
        `SELECT r."code", r."name"
         FROM "iam_user_roles" ur
         JOIN "iam_roles" r ON r."id" = ur."roleId"
         WHERE ur."userId" = $1`,
        [userId],
      ),
      this.dataSource.query<
        Array<{ newPerDay: number; reviewsPerDay: number }>
      >(
        `SELECT "newPerDay", "reviewsPerDay"
         FROM "vocab_study_settings"
         WHERE "userId" = $1`,
        [userId],
      ),
      this.dataSource.query<
        Array<{ dailyGoalMinutes: number; effectiveFrom: string }>
      >(
        `SELECT "dailyGoalMinutes", "effectiveFrom"
         FROM "daily_goal_histories"
         WHERE "userId" = $1
         ORDER BY "effectiveFrom" ASC`,
        [userId],
      ),
      this.dataSource.query<
        Array<{
          id: string;
          userAgent: string | null;
          ipAddress: string | null;
          signedInAt: Date;
          lastUsedAt: Date;
        }>
      >(
        `SELECT "id", "userAgent", "ipAddress", "created_at" AS "signedInAt", "lastUsedAt"
         FROM "iam_sessions"
         WHERE "userId" = $1
         ORDER BY "created_at" DESC`,
        [userId],
      ),
      this.dataSource.query<
        Array<{
          id: string;
          name: unknown;
          description: unknown;
          createdAt: Date;
        }>
      >(
        `SELECT "id", "name", "description", "created_at" AS "createdAt"
         FROM "vocab_folders"
         WHERE "authorId" = $1 AND "isSystem" = false AND "deleted_at" IS NULL
         ORDER BY "created_at" ASC`,
        [userId],
      ),
      this.dataSource.query<
        Array<{
          wordId: string;
          term: string;
          stage: string;
          stability: number;
          difficulty: number;
          intervalDays: number;
          dueAt: Date | null;
          lastReviewedAt: Date | null;
          reps: number;
          lapses: number;
          level: number;
        }>
      >(
        `SELECT m."wordId", w."term", m."stage", m."stability", m."difficulty",
                m."intervalDays", m."dueAt", m."lastReviewedAt", m."reps", m."lapses", m."level"
         FROM "vocab_memory_states" m
         JOIN "vocab_words" w ON w."id" = m."wordId"
         WHERE m."userId" = $1
         ORDER BY w."term" ASC`,
        [userId],
      ),
      this.dataSource.query<
        Array<{
          streak: number;
          points: number;
          totalXpEarned: number;
          dailyGoalMinutes: number;
          streakFreezes: number;
          unlockedBadges: string[];
          lastActivityDate: Date | null;
        }>
      >(
        `SELECT "streak", "points", "totalXpEarned", "dailyGoalMinutes",
                "streakFreezes", "unlockedBadges", "lastActivityDate"
         FROM "learning_profiles"
         WHERE "userId" = $1`,
        [userId],
      ),
      this.dataSource.query<
        Array<{
          id: string;
          type: string;
          title: string;
          xpEarned: number;
          localDate: string;
          timestamp: Date;
        }>
      >(
        `SELECT "id", "type", "title", "xpEarned", "localDate", "timestamp"
         FROM "activities"
         WHERE "userId" = $1
         ORDER BY "timestamp" DESC`,
        [userId],
      ),
      this.dataSource.query<
        Array<{
          id: string;
          materialId: string;
          score: number | null;
          createdAt: Date;
        }>
      >(
        `SELECT "id", "materialId", "score", "created_at" AS "createdAt"
         FROM "activity_logs"
         WHERE "userId" = $1
         ORDER BY "created_at" DESC`,
        [userId],
      ),
      this.dataSource.query<
        Array<{
          id: string;
          title: unknown;
          description: unknown;
          isRead: boolean;
          path: string | null;
          createdAt: Date;
        }>
      >(
        `SELECT "id", "title", "description", "isRead", "path", "created_at" AS "createdAt"
         FROM "notifications"
         WHERE "userId" = $1
         ORDER BY "created_at" DESC`,
        [userId],
      ),
      this.dataSource.query<
        Array<{
          inAppEnabled: boolean;
          emailEnabled: boolean;
          localTime: string;
          weekdays: number[];
        }>
      >(
        `SELECT "inAppEnabled", "emailEnabled", "localTime", "weekdays"
         FROM "reminder_settings"
         WHERE "userId" = $1`,
        [userId],
      ),
    ]);

    const today = new Date().toISOString().slice(0, 10);
    const headerPayload = {
      readme: EXPORT_README,
      exportedAt: new Date().toISOString(),
      account: {
        email: account.email,
        fullName: account.fullName,
        phone: account.phone,
        avatarUrl: account.avatarUrl,
        authProvider: account.authProvider,
        providerId: account.providerId,
        timeZone: account.timeZone,
        timeZoneMode: account.timeZoneMode,
        createdAt: account.createdAt,
        roles: roles.map((r) => r.name),
      },
      settings: {
        study: studySettings[0] ?? null,
        dailyGoalHistory: goalHistory,
        reminders: reminderSettings[0] ?? null,
      },
      sessions,
      folders,
      memory,
      progress: {
        profile: profile[0] ?? null,
        activities,
      },
      dictation,
      notifications,
      reports: [],
    };

    const dataSource = this.dataSource;
    async function* generateJson(): AsyncGenerator<string> {
      const prefix = JSON.stringify(headerPayload);
      yield `${prefix.slice(0, -1)},"reviews":[`;

      let offset = 0;
      let first = true;
      while (true) {
        const batch = await dataSource.query<
          Array<{
            id: string;
            wordId: string;
            term: string;
            kind: string;
            rating: number;
            reviewedAt: Date;
            localDate: string;
            timeZone: string;
            status: string;
          }>
        >(
          `SELECT r."id", r."wordId", w."term", r."kind", r."rating",
                  r."reviewedAt", r."localDate", r."timeZone", r."status"
           FROM "vocab_review_logs" r
           JOIN "vocab_words" w ON w."id" = r."wordId"
           WHERE r."userId" = $1
           ORDER BY r."reviewedAt" ASC, r."id" ASC
           LIMIT $2 OFFSET $3`,
          [userId, REVIEW_EXPORT_BATCH_SIZE, offset],
        );
        if (batch.length === 0) break;

        for (const row of batch) {
          yield `${first ? '' : ','}${JSON.stringify(row)}`;
          first = false;
        }
        offset += batch.length;
        if (batch.length < REVIEW_EXPORT_BATCH_SIZE) break;
      }

      yield ']}';
    }

    return {
      filename: `lumen-data-${today}.json`,
      stream: Readable.from(generateJson()),
    };
  }

  async sendDeletionCode(userId: string): Promise<void> {
    const account = await this.findAccountOrThrow(userId);
    const code = randomInt(100_000, 1_000_000).toString();
    const hash = await this.hashingService.hash(code);
    const client = this.redisService.getClient();

    await client.set(
      deletionCodeKey(userId),
      hash,
      'EX',
      DELETION_CODE_TTL_SECONDS,
    );
    await client.del(deletionAttemptsKey(userId));

    try {
      await this.iamEmailService.sendOtpEmail(account.email, code, Locale.EN);
    } catch (error) {
      await client.del(deletionCodeKey(userId), deletionAttemptsKey(userId));
      throw error;
    }
  }

  async deleteAccount(userId: string, code: string): Promise<void> {
    const client = this.redisService.getClient();
    const codeKey = deletionCodeKey(userId);
    const attemptsKey = deletionAttemptsKey(userId);

    const storedHash = await client.get(codeKey);
    if (!storedHash) {
      throw new AppException(AccessEx.DeletionCodeInvalid);
    }

    const attempts = await client.incr(attemptsKey);
    if (attempts === 1) {
      await client.expire(attemptsKey, DELETION_CODE_TTL_SECONDS);
    }
    if (attempts > MAX_DELETION_ATTEMPTS) {
      await client.del(codeKey, attemptsKey);
      throw new AppException(AccessEx.DeletionCodeInvalid);
    }

    const isValid = await this.hashingService.compare(code, storedHash);
    if (!isValid) {
      if (attempts >= MAX_DELETION_ATTEMPTS) {
        await client.del(codeKey, attemptsKey);
      }
      throw new AppException(AccessEx.DeletionCodeInvalid);
    }

    const deleted = await this.dataSource.transaction(async (manager) => {
      const accountRows = await manager.query<
        Array<{ email: string; avatarStorageKey: string | null }>
      >(
        `SELECT "email", "avatarStorageKey"
         FROM "iam_users"
         WHERE "id" = $1 AND "deleted_at" IS NULL
         FOR UPDATE`,
        [userId],
      );
      const account = accountRows[0];
      if (!account) throw new AppException(AuthEx.UserNotFound);

      // Lock the ADMIN role row to serialize last-admin checks (AC-448).
      const adminRoleRows = await manager.query<Array<{ id: string }>>(
        `SELECT "id" FROM "iam_roles" WHERE "code" = $1 FOR UPDATE`,
        [SystemRole.ADMIN],
      );
      const adminRoleId = adminRoleRows[0]?.id;
      if (adminRoleId) {
        const activeAdmins = await manager.query<Array<{ userId: string }>>(
          `SELECT ur."userId"
           FROM "iam_user_roles" ur
           JOIN "iam_users" u ON u."id" = ur."userId"
           WHERE ur."roleId" = $1
             AND u."deleted_at" IS NULL
             AND u."lockedAt" IS NULL`,
          [adminRoleId],
        );
        const isCallerAdmin = activeAdmins.some((row) => row.userId === userId);
        if (isCallerAdmin && activeAdmins.length <= 1) {
          throw new AppException(AccessEx.LastAdmin);
        }
      }

      await manager.query(
        `UPDATE "content_reports" SET "userId" = NULL, "note" = NULL WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(
        `UPDATE "vocab_folders" SET "authorId" = NULL WHERE "authorId" = $1 AND "isSystem" = true`,
        [userId],
      );
      await manager.query(
        `DELETE FROM "vocab_folders" WHERE "authorId" = $1 AND "isSystem" = false`,
        [userId],
      );
      await manager.query(`DELETE FROM "iam_user_roles" WHERE "userId" = $1`, [
        userId,
      ]);
      await manager.query(`DELETE FROM "iam_sessions" WHERE "userId" = $1`, [
        userId,
      ]);
      await manager.query(
        `DELETE FROM "learning_profiles" WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(
        `DELETE FROM "daily_goal_histories" WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(`DELETE FROM "activities" WHERE "userId" = $1`, [
        userId,
      ]);
      await manager.query(`DELETE FROM "activity_logs" WHERE "userId" = $1`, [
        userId,
      ]);
      await manager.query(`DELETE FROM "notifications" WHERE "userId" = $1`, [
        userId,
      ]);
      await manager.query(
        `DELETE FROM "reminder_deliveries" WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(
        `DELETE FROM "reminder_settings" WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(
        `DELETE FROM "vocab_memory_states" WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(
        `DELETE FROM "vocab_review_logs" WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(
        `DELETE FROM "vocab_study_settings" WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(
        `DELETE FROM "vocab_user_progress" WHERE "userId" = $1`,
        [userId],
      );
      await manager.query(`DELETE FROM "iam_users" WHERE "id" = $1`, [userId]);

      return account;
    });

    await client.del(
      codeKey,
      attemptsKey,
      `otp:${deleted.email.toLowerCase()}`,
    );
    await this.cacheManager.del(userProfileCacheKey(userId));
    if (deleted.avatarStorageKey) {
      await this.storedFileRemover.remove(deleted.avatarStorageKey);
    }
  }

  private async findAccountOrThrow(userId: string): Promise<AccountRow> {
    const rows = await this.dataSource.query<AccountRow[]>(
      `SELECT "id", "email", "fullName", "phone", "avatarUrl", "avatarStorageKey",
              "authProvider", "providerId", "timeZone", "timeZoneMode", "created_at" AS "createdAt"
       FROM "iam_users"
       WHERE "id" = $1 AND "deleted_at" IS NULL`,
      [userId],
    );
    if (!rows[0]) throw new AppException(AuthEx.UserNotFound);
    return rows[0];
  }
}
