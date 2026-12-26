import type { AnalyticsPeriodDays } from '../dtos/learner-analytics.dto';

export class GetLearnerAnalyticsQuery {
  constructor(public readonly days: AnalyticsPeriodDays) {}
}
