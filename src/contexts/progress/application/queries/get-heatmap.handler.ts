import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { LEARNER_TIME_ZONE_REPOSITORY } from '../../../../shared/application/ports/learner-time-zone.repository';
import type { ILearnerTimeZoneRepository } from '../../../../shared/application/ports/learner-time-zone.repository';
import { addDays, toDayInZone } from '../../../../shared/utils';
import { GetHeatmapQuery } from './get-heatmap.query';
import { ACTIVITY_REPOSITORY } from '../../domain/repositories/activity.repository.interface';
import type { IActivityRepository } from '../../domain/repositories/activity.repository.interface';

@QueryHandler(GetHeatmapQuery)
export class GetHeatmapHandler implements IQueryHandler<GetHeatmapQuery> {
  constructor(
    @Inject(ACTIVITY_REPOSITORY)
    private readonly activityRepo: IActivityRepository,
    @Inject(LEARNER_TIME_ZONE_REPOSITORY)
    private readonly timeZoneRepo: ILearnerTimeZoneRepository,
  ) {}

  async execute(
    query: GetHeatmapQuery,
  ): Promise<{ date: string; count: number }[]> {
    const { userId, year, days } = query;
    if (year) {
      return this.activityRepo.getHeatmapData(
        userId,
        `${year}-01-01`,
        `${year}-12-31`,
      );
    }

    const timeZone = await this.timeZoneRepo.findTimeZone(userId);
    const today = toDayInZone(new Date(), timeZone);
    return this.activityRepo.getHeatmapData(userId, addDays(today, -days));
  }
}
