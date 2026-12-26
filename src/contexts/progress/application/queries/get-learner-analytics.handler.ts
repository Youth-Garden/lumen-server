import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import {
  addDays,
  startOfDayInZone,
  toDayInZone,
} from '../../../../shared/utils';
import {
  LearnerAnalyticsDailyDto,
  LearnerAnalyticsResponseDto,
  LearnerAnalyticsTotalsDto,
  MaskedCountDto,
} from '../responses/learner-analytics.response.dto';
import { GetLearnerAnalyticsQuery } from './get-learner-analytics.query';

const NEW_LEARNERS_ZONE = 'Asia/Ho_Chi_Minh';
const SMALL_GROUP_MIN = 1;
const SMALL_GROUP_MAX = 4;

export function maskPeopleCount(count: number): MaskedCountDto {
  if (count >= SMALL_GROUP_MIN && count <= SMALL_GROUP_MAX) {
    return { value: null, isSmall: true };
  }
  return { value: count, isSmall: false };
}

interface ReviewAggregateRow {
  day: string;
  activeLearners: number;
  wordsStarted: number;
  wordsReviewed: number;
}

interface ReviewWindowTotalsRow {
  activeLearners: number;
  wordsStarted: number;
  wordsReviewed: number;
}

interface NewUserRow {
  createdAt: Date;
}

@QueryHandler(GetLearnerAnalyticsQuery)
export class GetLearnerAnalyticsHandler implements IQueryHandler<
  GetLearnerAnalyticsQuery,
  LearnerAnalyticsResponseDto
> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({
    days,
  }: GetLearnerAnalyticsQuery): Promise<LearnerAnalyticsResponseDto> {
    const today = toDayInZone(new Date(), NEW_LEARNERS_ZONE);
    const currentStart = addDays(today, 1 - days);
    const previousStart = addDays(currentStart, -days);
    const previousEnd = addDays(currentStart, -1);

    const windowStartAt = startOfDayInZone(previousStart, NEW_LEARNERS_ZONE);
    const windowEndAt = startOfDayInZone(addDays(today, 1), NEW_LEARNERS_ZONE);

    const [newUsers, dailyReviews, currentTotalsRows, previousTotalsRows] =
      await Promise.all([
        this.dataSource.query<NewUserRow[]>(
          `SELECT "created_at" AS "createdAt"
           FROM "iam_users"
           WHERE "deleted_at" IS NULL
             AND "created_at" >= $1
             AND "created_at" < $2`,
          [windowStartAt, windowEndAt],
        ),
        this.dataSource.query<ReviewAggregateRow[]>(
          `SELECT to_char("localDate", 'YYYY-MM-DD') AS "day",
                  COUNT(DISTINCT "userId")::int AS "activeLearners",
                  COUNT(*) FILTER (WHERE "stateBefore" IS NULL)::int AS "wordsStarted",
                  COUNT(*) FILTER (WHERE "stateBefore" IS NOT NULL)::int AS "wordsReviewed"
           FROM "vocab_review_logs"
           WHERE "status" = 'ACTIVE'
             AND "kind" <> 'INTRO'
             AND "localDate" >= $1::date
             AND "localDate" <= $2::date
           GROUP BY "localDate"`,
          [currentStart, today],
        ),
        this.dataSource.query<ReviewWindowTotalsRow[]>(
          `SELECT COUNT(DISTINCT "userId")::int AS "activeLearners",
                  COUNT(*) FILTER (WHERE "stateBefore" IS NULL)::int AS "wordsStarted",
                  COUNT(*) FILTER (WHERE "stateBefore" IS NOT NULL)::int AS "wordsReviewed"
           FROM "vocab_review_logs"
           WHERE "status" = 'ACTIVE'
             AND "kind" <> 'INTRO'
             AND "localDate" >= $1::date
             AND "localDate" <= $2::date`,
          [currentStart, today],
        ),
        this.dataSource.query<ReviewWindowTotalsRow[]>(
          `SELECT COUNT(DISTINCT "userId")::int AS "activeLearners",
                  COUNT(*) FILTER (WHERE "stateBefore" IS NULL)::int AS "wordsStarted",
                  COUNT(*) FILTER (WHERE "stateBefore" IS NOT NULL)::int AS "wordsReviewed"
           FROM "vocab_review_logs"
           WHERE "status" = 'ACTIVE'
             AND "kind" <> 'INTRO'
             AND "localDate" >= $1::date
             AND "localDate" <= $2::date`,
          [previousStart, previousEnd],
        ),
      ]);

    const newLearnersByDay = new Map<string, number>();
    let currentNewLearners = 0;
    let previousNewLearners = 0;

    for (const row of newUsers) {
      const day = toDayInZone(new Date(row.createdAt), NEW_LEARNERS_ZONE);
      if (day >= currentStart && day <= today) {
        currentNewLearners += 1;
        newLearnersByDay.set(day, (newLearnersByDay.get(day) ?? 0) + 1);
      } else if (day >= previousStart && day <= previousEnd) {
        previousNewLearners += 1;
      }
    }

    const reviewByDay = new Map(dailyReviews.map((row) => [row.day, row]));
    const daily: LearnerAnalyticsDailyDto[] = [];
    for (let i = 0; i < days; i++) {
      const date = addDays(currentStart, i);
      const review = reviewByDay.get(date);
      daily.push({
        date,
        newLearners: maskPeopleCount(newLearnersByDay.get(date) ?? 0),
        activeLearners: maskPeopleCount(review?.activeLearners ?? 0),
        wordsStarted: review?.wordsStarted ?? 0,
        wordsReviewed: review?.wordsReviewed ?? 0,
      });
    }

    const currentReview = currentTotalsRows[0] ?? {
      activeLearners: 0,
      wordsStarted: 0,
      wordsReviewed: 0,
    };
    const previousReview = previousTotalsRows[0] ?? {
      activeLearners: 0,
      wordsStarted: 0,
      wordsReviewed: 0,
    };

    const totals: LearnerAnalyticsTotalsDto = {
      newLearners: maskPeopleCount(currentNewLearners),
      activeLearners: maskPeopleCount(currentReview.activeLearners),
      wordsStarted: currentReview.wordsStarted,
      wordsReviewed: currentReview.wordsReviewed,
    };
    const previousTotals: LearnerAnalyticsTotalsDto = {
      newLearners: maskPeopleCount(previousNewLearners),
      activeLearners: maskPeopleCount(previousReview.activeLearners),
      wordsStarted: previousReview.wordsStarted,
      wordsReviewed: previousReview.wordsReviewed,
    };

    return { totals, previousTotals, daily };
  }
}
