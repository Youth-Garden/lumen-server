import { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import { Activity } from '../entities/activity.entity';
import { ActivityType } from '../enums/progress.enum';

export const ACTIVITY_REPOSITORY = 'ACTIVITY_REPOSITORY';

export interface DailyActivityTotal {
  date: string;
  type: ActivityType;
  count: number;
  xpEarned: number;
  durationMinutes: number;
}

export interface IActivityRepository {
  findDailyTotals(
    userId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<DailyActivityTotal>>;
  findTodayActivities(userId: string): Promise<Activity[]>;
  getHeatmapData(
    userId: string,
    startDate: Date,
    endDate?: Date,
  ): Promise<{ date: string; count: number }[]>;
}
