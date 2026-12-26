import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional } from 'class-validator';

export const ANALYTICS_PERIOD_DAYS = [7, 30, 90] as const;
export type AnalyticsPeriodDays = (typeof ANALYTICS_PERIOD_DAYS)[number];

export class LearnerAnalyticsDto {
  @ApiPropertyOptional({ enum: ANALYTICS_PERIOD_DAYS, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn(ANALYTICS_PERIOD_DAYS)
  days: AnalyticsPeriodDays = 30;
}
