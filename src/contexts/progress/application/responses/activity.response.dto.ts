import { ApiProperty } from '@nestjs/swagger';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { ActivityType } from '../../domain/enums/progress.enum';

export class DailyActivityResponseDto {
  @ApiProperty({ example: '2026-07-16' })
  date: string;

  @ApiProperty({ enum: ActivityType })
  type: ActivityType;

  @ApiProperty()
  count: number;

  @ApiProperty()
  xpEarned: number;

  @ApiProperty()
  durationMinutes: number;
}

export class ActivityListResponseDto extends PaginatedResponseDto<DailyActivityResponseDto> {
  @ApiProperty({ type: [DailyActivityResponseDto] })
  declare items: DailyActivityResponseDto[];
}
