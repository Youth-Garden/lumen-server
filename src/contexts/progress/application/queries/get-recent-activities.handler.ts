import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { GetRecentActivitiesQuery } from './get-recent-activities.query';
import { ACTIVITY_REPOSITORY } from '../../domain/repositories/activity.repository.interface';
import type { IActivityRepository } from '../../domain/repositories/activity.repository.interface';
import { ActivityListResponseDto } from '../responses/activity.response.dto';

@QueryHandler(GetRecentActivitiesQuery)
export class GetRecentActivitiesHandler implements IQueryHandler<
  GetRecentActivitiesQuery,
  ActivityListResponseDto
> {
  constructor(
    @Inject(ACTIVITY_REPOSITORY)
    private readonly activityRepo: IActivityRepository,
  ) {}

  async execute({
    userId,
    page,
    limit,
  }: GetRecentActivitiesQuery): Promise<ActivityListResponseDto> {
    const { items, total } = await this.activityRepo.findDailyTotals(
      userId,
      page,
      limit,
    );
    return new PaginatedResponseDto(items, total, page, limit);
  }
}
