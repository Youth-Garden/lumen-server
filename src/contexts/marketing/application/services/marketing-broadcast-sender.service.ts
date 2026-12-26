import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { describeError } from '../../../../shared/infrastructure/logging/describe-error';
import {
  BroadcastStatus,
  MarketingAudience,
  MarketingPublishStatus,
} from '../../domain/enums/marketing.enum';
import { audienceWhereClause } from './marketing-audience.service';

interface ClaimedBroadcast {
  id: string;
  title: Record<string, string>;
  body: Record<string, string>;
  path: string | null;
  audience: MarketingAudience;
}

@Injectable()
export class MarketingBroadcastSenderService {
  private readonly logger = new Logger(MarketingBroadcastSenderService.name);

  constructor(private readonly dataSource: DataSource) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async processDueBroadcasts(): Promise<void> {
    try {
      const due = await this.dataSource.query<Array<{ id: string }>>(
        `SELECT b."id"
         FROM "marketing_broadcasts" b
         LEFT JOIN "marketing_campaigns" c ON c."id" = b."campaignId"
         WHERE b."deleted_at" IS NULL
           AND (
             (b."status" = $1 AND b."scheduledAt" <= now())
             OR (b."status" = $2 AND b."sendingStartedAt" <= now() - interval '5 minutes')
           )
           AND (
             b."campaignId" IS NULL
             OR (c."status" = $3 AND c."startsAt" <= now() AND c."endsAt" >= now())
           )`,
        [
          BroadcastStatus.SCHEDULED,
          BroadcastStatus.SENDING,
          MarketingPublishStatus.PUBLISHED,
        ],
      );

      for (const row of due) {
        await this.deliverBroadcast(row.id, true);
      }
    } catch (error: unknown) {
      this.logger.error(`Broadcast scheduler failed: ${describeError(error)}`);
    }
  }

  async deliverBroadcast(
    broadcastId: string,
    allowStuckRetry = false,
  ): Promise<boolean> {
    const claimed = await this.claimBroadcast(broadcastId, allowStuckRetry);
    if (!claimed) return false;

    const whereClause = audienceWhereClause(claimed.audience, 'u');
    await this.dataSource.query(
      `INSERT INTO "notifications" (
         "id", "userId", "title", "description", "isRead",
         "broadcastId", "path", "created_at", "updated_at"
       )
       SELECT uuid_generate_v4(), u."id", $2::jsonb, $3::jsonb, false,
              $1::uuid, $4, now(), now()
       FROM "iam_users" u
       WHERE ${whereClause}
       ON CONFLICT ("broadcastId", "userId") WHERE "broadcastId" IS NOT NULL
       DO NOTHING`,
      [
        claimed.id,
        JSON.stringify(claimed.title),
        JSON.stringify(claimed.body),
        claimed.path,
      ],
    );

    await this.dataSource.query(
      `UPDATE "marketing_broadcasts"
       SET "status" = $2,
           "sentAt" = now(),
           "recipientCount" = (
             SELECT COUNT(*)::int FROM "notifications" WHERE "broadcastId" = $1
           ),
           "updated_at" = now()
       WHERE "id" = $1`,
      [claimed.id, BroadcastStatus.SENT],
    );

    return true;
  }

  private async claimBroadcast(
    broadcastId: string,
    allowStuckRetry: boolean,
  ): Promise<ClaimedBroadcast | null> {
    const rows = await this.dataSource.query<ClaimedBroadcast[]>(
      allowStuckRetry
        ? `UPDATE "marketing_broadcasts"
           SET "status" = $2, "sendingStartedAt" = now(), "updated_at" = now()
           WHERE "id" = $1
             AND "deleted_at" IS NULL
             AND (
               "status" IN ($3, $4)
               OR ("status" = $2 AND "sendingStartedAt" <= now() - interval '5 minutes')
             )
           RETURNING "id", "title", "body", "path", "audience"`
        : `UPDATE "marketing_broadcasts"
           SET "status" = $2, "sendingStartedAt" = now(), "updated_at" = now()
           WHERE "id" = $1
             AND "deleted_at" IS NULL
             AND "status" IN ($3, $4)
           RETURNING "id", "title", "body", "path", "audience"`,
      [
        broadcastId,
        BroadcastStatus.SENDING,
        BroadcastStatus.DRAFT,
        BroadcastStatus.SCHEDULED,
      ],
    );
    return rows[0] ?? null;
  }
}
