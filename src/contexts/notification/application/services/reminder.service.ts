import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { createHmac, createHash, randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { TypedConfigService } from '../../../../shared/infrastructure/config';
import { EmailService } from '../../../../shared/infrastructure/mail/email.service';
import {
  validateReminderSettings,
  type ReminderSettingsInput,
} from '../../domain/reminder-rules';
import {
  getLearnerLocalTime,
  isReminderTimeReached,
} from '../../domain/reminder-time';
import { ReminderSettingsResponseDto } from '../responses/reminder-settings.response.dto';

interface ReminderCandidateRow {
  userId: string;
  email: string;
  language: string;
  timeZone: string;
  lockedAt: Date | null;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  localTime: string;
  weekdays: number[];
  reviewsPerDay: number;
  unsubscribeTokenHash: string | null;
}

@Injectable()
export class ReminderService {
  private readonly logger = new Logger(ReminderService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly emailService: EmailService,
    private readonly configService: TypedConfigService,
  ) {}

  async getSettings(userId: string): Promise<ReminderSettingsResponseDto> {
    const settings = await this.dataSource.query<
      Array<{
        inAppEnabled: boolean;
        emailEnabled: boolean;
        localTime: string;
        weekdays: number[];
      }>
    >(
      `SELECT "inAppEnabled", "emailEnabled", "localTime", "weekdays"
       FROM reminder_settings WHERE "userId" = $1`,
      [userId],
    );
    const value = settings[0] ?? {
      inAppEnabled: false,
      emailEnabled: false,
      localTime: '20:00',
      weekdays: [],
    };
    return {
      ...value,
      isEmailPaused: await this.isEmailPaused(userId),
    };
  }

  async updateSettings(
    userId: string,
    input: ReminderSettingsInput,
  ): Promise<ReminderSettingsResponseDto> {
    const value = validateReminderSettings(input);
    const tokenHash = this.createUnsubscribeTokenHash(userId);
    await this.dataSource.query(
      `INSERT INTO reminder_settings
         ("userId", "inAppEnabled", "emailEnabled", "localTime", "weekdays", "unsubscribeTokenHash", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT ("userId") DO UPDATE SET
         "inAppEnabled" = EXCLUDED."inAppEnabled",
         "emailEnabled" = EXCLUDED."emailEnabled",
         "localTime" = EXCLUDED."localTime",
         "weekdays" = EXCLUDED."weekdays",
         "unsubscribeTokenHash" = COALESCE(reminder_settings."unsubscribeTokenHash", EXCLUDED."unsubscribeTokenHash"),
         "updatedAt" = now()`,
      [
        userId,
        value.inAppEnabled,
        value.emailEnabled,
        value.localTime,
        value.weekdays,
        tokenHash,
      ],
    );
    return this.getSettings(userId);
  }

  async unsubscribe(token: string): Promise<void> {
    if (!token) return;
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await this.dataSource.query(
      `UPDATE reminder_settings
       SET "emailEnabled" = false, "updatedAt" = now()
       WHERE "unsubscribeTokenHash" = $1`,
      [tokenHash],
    );
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async processDueReminders(): Promise<void> {
    const candidates = await this.dataSource.query<ReminderCandidateRow[]>(
      `SELECT u."id" AS "userId", u.email, u.language, u."timeZone",
              u."lockedAt", rs."inAppEnabled", rs."emailEnabled",
              rs."localTime", rs."weekdays",
              COALESCE(ss."reviewsPerDay", 100) AS "reviewsPerDay",
              rs."unsubscribeTokenHash"
       FROM reminder_settings rs
       JOIN iam_users u ON u."id" = rs."userId"
       LEFT JOIN vocab_study_settings ss ON ss."userId" = u."id"
       WHERE rs."inAppEnabled" = true OR rs."emailEnabled" = true`,
    );

    const now = new Date();
    for (const candidate of candidates) {
      await this.processCandidate(candidate, now);
    }
  }

  private async processCandidate(
    candidate: ReminderCandidateRow,
    now: Date,
  ): Promise<void> {
    if (candidate.lockedAt) return;
    if (
      !isReminderTimeReached(
        now,
        candidate.timeZone,
        candidate.localTime,
        candidate.weekdays,
      )
    ) {
      return;
    }

    const local = getLearnerLocalTime(now, candidate.timeZone);
    const dueCount = await this.countDue(candidate.userId, now);
    if (dueCount === 0) return;

    const studied = await this.getStudiedState(
      candidate.userId,
      local.date,
      candidate.reviewsPerDay,
    );
    if (studied.studiedToday || studied.reviewLimitReached) return;

    if (candidate.inAppEnabled) {
      await this.deliverAppReminder(candidate.userId, local.date, dueCount);
    }
    if (
      candidate.emailEnabled &&
      !(await this.isEmailPaused(candidate.userId))
    ) {
      await this.deliverEmailReminder(candidate, local.date, dueCount, now);
    }
  }

  private async countDue(userId: string, now: Date): Promise<number> {
    const rows = await this.dataSource.query<Array<{ count: string }>>(
      `SELECT COUNT(*)::text AS count
       FROM vocab_memory_states
       WHERE "userId" = $1
         AND "dueAt" IS NOT NULL
         AND "dueAt" <= $2`,
      [userId, now],
    );
    return Number(rows[0]?.count ?? 0);
  }

  private async getStudiedState(
    userId: string,
    localDate: string,
    reviewsPerDay: number,
  ): Promise<{ studiedToday: boolean; reviewLimitReached: boolean }> {
    const rows = await this.dataSource.query<
      Array<{ studied: string; reviews: string }>
    >(
      `SELECT
         COUNT(*)::text AS studied,
         COUNT(*) FILTER (
           WHERE (rl."stateBefore")->>'stage' = 'review'
         )::text AS reviews
       FROM vocab_review_logs rl
       WHERE rl."userId" = $1
         AND rl."localDate" = $2
         AND rl.status <> 'undone'`,
      [userId, localDate],
    );
    const studied = Number(rows[0]?.studied ?? 0);
    const reviews = Number(rows[0]?.reviews ?? 0);
    return {
      studiedToday: studied > 0,
      reviewLimitReached: reviews >= reviewsPerDay,
    };
  }

  private async isEmailPaused(userId: string): Promise<boolean> {
    const rows = await this.dataSource.query<Array<{ latestAt: Date | null }>>(
      `SELECT MAX("reviewedAt") AS "latestAt"
       FROM vocab_review_logs
       WHERE "userId" = $1 AND status <> 'undone'`,
      [userId],
    );
    const latestAt = rows[0]?.latestAt;
    if (!latestAt) return true;
    return Date.now() - new Date(latestAt).getTime() > 14 * 24 * 60 * 60 * 1000;
  }

  private async deliverAppReminder(
    userId: string,
    localDate: string,
    dueCount: number,
  ): Promise<void> {
    const inserted = await this.insertDelivery(userId, 'in_app', localDate);
    if (!inserted) return;

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `DELETE FROM notifications
         WHERE "userId" = $1 AND kind = 'reminder'`,
        [userId],
      );
      await manager.query(
        `INSERT INTO notifications
           ("id", "userId", "title", "description", "isRead", "broadcastId", "path", "kind", "created_at", "updated_at")
         VALUES ($1, $2, $3, $4, false, null, '/study', 'reminder', now(), now())`,
        [
          randomUUID(),
          userId,
          JSON.stringify({
            vi: `${dueCount} từ cần ôn`,
            en: `${dueCount} words to review`,
          }),
          JSON.stringify({
            vi: 'Hãy tiếp tục luyện tập hôm nay.',
            en: 'Continue your review today.',
          }),
        ],
      );
    });
    await this.markDeliverySent(inserted);
  }

  private async deliverEmailReminder(
    candidate: ReminderCandidateRow,
    localDate: string,
    dueCount: number,
    now: Date,
  ): Promise<void> {
    const deliveryId = await this.getOrCreateDelivery(
      candidate.userId,
      'email',
      localDate,
    );
    if (!deliveryId) return;

    const delivery = await this.dataSource.query<
      Array<{
        status: 'pending' | 'sent' | 'failed';
        attemptCount: number;
        lastAttemptAt: Date | null;
      }>
    >(
      `SELECT status, "attemptCount", "lastAttemptAt"
       FROM reminder_deliveries WHERE "id" = $1`,
      [deliveryId],
    );
    const state = delivery[0];
    if (!state || state.status === 'sent' || state.attemptCount >= 3) return;
    if (
      state.lastAttemptAt &&
      now.getTime() - new Date(state.lastAttemptAt).getTime() >
        2 * 60 * 60 * 1000
    ) {
      return;
    }

    await this.dataSource.query(
      `UPDATE reminder_deliveries
       SET "attemptCount" = "attemptCount" + 1,
           "lastAttemptAt" = now(),
           status = 'pending'
       WHERE "id" = $1`,
      [deliveryId],
    );

    const token = this.createUnsubscribeToken(candidate.userId);
    const frontendUrl = this.configService.app.frontendUrl.replace(/\/$/, '');
    const backendUrl = (
      this.configService.app.backendUrl ?? frontendUrl
    ).replace(/\/$/, '');
    const unsubscribePostUrl = `${backendUrl}/reminders/unsubscribe?token=${encodeURIComponent(token)}`;
    const isVi = candidate.language === 'vi';
    const title = isVi ? 'Đến lúc ôn tập' : 'Time to review';
    const countText = isVi
      ? `${dueCount} từ đang chờ ôn tập`
      : `${dueCount} words are ready for review`;
    const reviewText = isVi ? 'Bắt đầu ôn tập' : 'Start reviewing';
    const unsubscribeText = isVi
      ? 'Tắt email nhắc nhở'
      : 'Turn off email reminders';
    const result = await this.emailService.send({
      to: candidate.email,
      templateName: 'reminder',
      subject: title,
      data: {
        title,
        countText,
        reviewText,
        reviewUrl: `${frontendUrl}/study`,
        unsubscribeText,
        unsubscribeUrl: `${frontendUrl}/unsubscribe?token=${encodeURIComponent(token)}`,
      },
      headers: {
        'List-Unsubscribe': `<${unsubscribePostUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    });

    await this.dataSource.query(
      `UPDATE reminder_deliveries
       SET status = $2,
           "sentAt" = CASE WHEN $2 = 'sent' THEN now() ELSE null END
       WHERE "id" = $1`,
      [deliveryId, result.success ? 'sent' : 'failed'],
    );
  }

  private async insertDelivery(
    userId: string,
    channel: 'in_app' | 'email',
    localDate: string,
  ): Promise<string | null> {
    const rows = await this.dataSource.query<Array<{ id: string }>>(
      `INSERT INTO reminder_deliveries
         ("id", "userId", "channel", "localDate", "status", "attemptCount", "createdAt")
       VALUES ($1, $2, $3, $4, 'pending', 0, now())
       ON CONFLICT ("userId", "channel", "localDate") DO NOTHING
       RETURNING "id"`,
      [randomUUID(), userId, channel, localDate],
    );
    return rows[0]?.id ?? null;
  }

  private async getOrCreateDelivery(
    userId: string,
    channel: 'in_app' | 'email',
    localDate: string,
  ): Promise<string | null> {
    const inserted = await this.insertDelivery(userId, channel, localDate);
    if (inserted) return inserted;
    const rows = await this.dataSource.query<Array<{ id: string }>>(
      `SELECT "id" FROM reminder_deliveries
       WHERE "userId" = $1 AND "channel" = $2 AND "localDate" = $3`,
      [userId, channel, localDate],
    );
    return rows[0]?.id ?? null;
  }

  private async markDeliverySent(deliveryId: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE reminder_deliveries
       SET status = 'sent', "sentAt" = now()
       WHERE "id" = $1`,
      [deliveryId],
    );
  }

  private createUnsubscribeToken(userId: string): string {
    return createHmac('sha256', this.configService.app.cookieSecret)
      .update(userId)
      .digest('base64url');
  }

  private createUnsubscribeTokenHash(userId: string): string {
    return createHash('sha256')
      .update(this.createUnsubscribeToken(userId))
      .digest('hex');
  }
}
