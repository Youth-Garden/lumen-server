import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  MARKETING_AUDIENCES,
  MarketingAudience,
} from '../../domain/enums/marketing.enum';
import { maskMarketingCount } from '../../domain/marketing-rules';
import { AudienceSizeResponseDto } from '../responses/marketing.response.dto';

export function audienceWhereClause(
  audience: MarketingAudience,
  userAlias = 'u',
): string {
  const activeAccount = `${userAlias}."deleted_at" IS NULL AND ${userAlias}."lockedAt" IS NULL`;
  const studiedRecently = `EXISTS (
    SELECT 1 FROM "vocab_review_logs" r
    WHERE r."userId" = ${userAlias}."id"
      AND r."status" = 'ACTIVE'
      AND r."kind" <> 'INTRO'
      AND r."reviewedAt" >= now() - interval '7 days'
  )`;

  switch (audience) {
    case MarketingAudience.ALL:
      return activeAccount;
    case MarketingAudience.NEW:
      return `${activeAccount} AND ${userAlias}."created_at" >= now() - interval '7 days'`;
    case MarketingAudience.ACTIVE:
      return `${activeAccount} AND ${studiedRecently}`;
    case MarketingAudience.INACTIVE:
      return `${activeAccount} AND ${userAlias}."created_at" < now() - interval '7 days' AND NOT ${studiedRecently}`;
  }
}

@Injectable()
export class MarketingAudienceService {
  constructor(private readonly dataSource: DataSource) {}

  async getAudienceSizes(): Promise<AudienceSizeResponseDto[]> {
    const results = await Promise.all(
      MARKETING_AUDIENCES.map(async (audience) => {
        const rows = await this.dataSource.query<Array<{ count: number }>>(
          `SELECT COUNT(*)::int AS count FROM "iam_users" u WHERE ${audienceWhereClause(audience, 'u')}`,
        );
        const masked = maskMarketingCount(rows[0]?.count ?? 0);
        return {
          audience,
          size: masked.value,
          isSmall: masked.isSmall,
        };
      }),
    );
    return results;
  }

  async matchesAudience(
    userId: string,
    audience: MarketingAudience,
  ): Promise<boolean> {
    const rows = await this.dataSource.query<Array<{ ok: boolean }>>(
      `SELECT EXISTS (
        SELECT 1 FROM "iam_users" u
        WHERE u."id" = $1 AND ${audienceWhereClause(audience, 'u')}
      ) AS ok`,
      [userId],
    );
    return Boolean(rows[0]?.ok);
  }
}
