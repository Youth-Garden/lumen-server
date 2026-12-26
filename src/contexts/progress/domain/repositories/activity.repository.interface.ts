import { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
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
  findStudyMinutes(userId: string, day: string): Promise<number>;
  getHeatmapData(
    userId: string,
    firstDay: string,
    lastDay?: string,
  ): Promise<{ date: string; count: number }[]>;
}
