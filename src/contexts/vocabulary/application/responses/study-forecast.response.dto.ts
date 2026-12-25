import { ApiProperty } from '@nestjs/swagger';
import type { ForecastDay } from '../../domain/memory/study-forecast';

export class ForecastDayDto implements ForecastDay {
  @ApiProperty({ example: '2026-12-25' })
  date: string;

  @ApiProperty({ description: 'Today includes overdue words' })
  dueCount: number;
}
