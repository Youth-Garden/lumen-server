import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type {
  ILeaderboardRepository,
  LeaderboardPage,
} from '../../application/ports/leaderboard.repository';

const ALL_TIME_SCORES = `
  SELECT "userId", "totalXpEarned" AS xp
  FROM learning_profiles
  WHERE "totalXpEarned" > 0`;

const SCORES_SINCE = `
  SELECT "userId", SUM("xpEarned")::int AS xp
  FROM activities
  WHERE "timestamp" >= $4
  GROUP BY "userId"
  HAVING SUM("xpEarned") > 0`;

@Injectable()
export class LeaderboardRepository implements ILeaderboardRepository {
  constructor(private readonly dataSource: DataSource) {}

  findAllTime(
    userId: string,
    page: number,
    limit: number,
  ): Promise<LeaderboardPage> {
    return this.findPage(ALL_TIME_SCORES, userId, page, limit, []);
  }

  findSince(
    since: Date,
    userId: string,
    page: number,
    limit: number,
  ): Promise<LeaderboardPage> {
    return this.findPage(SCORES_SINCE, userId, page, limit, [since]);
  }

  private async findPage(
    scores: string,
    userId: string,
    page: number,
    limit: number,
    scoreParameters: Date[],
  ): Promise<LeaderboardPage> {
    const [result] = await this.dataSource.query<LeaderboardPage[]>(
      `
      WITH scores AS (${scores}
      ),
      ranked AS MATERIALIZED (
        SELECT
          RANK() OVER (ORDER BY scores.xp DESC)::int AS "rank",
          scores."userId",
          users."fullName",
          users."avatarUrl",
          scores.xp
        FROM scores
        JOIN iam_users users ON users.id = scores."userId"
      ),
      page AS (
        SELECT * FROM ranked ORDER BY xp DESC, "userId" LIMIT $2 OFFSET $3
      )
      SELECT
        (SELECT COUNT(*)::int FROM ranked) AS "totalItems",
        (SELECT row_to_json(ranked) FROM ranked WHERE "userId" = $1) AS "currentUser",
        (
          SELECT COALESCE(json_agg(page ORDER BY page.xp DESC, page."userId"), '[]')
          FROM page
        ) AS items
      `,
      [userId, limit, (page - 1) * limit, ...scoreParameters],
    );
    return result;
  }
}
