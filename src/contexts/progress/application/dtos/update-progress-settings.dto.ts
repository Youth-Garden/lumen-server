import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateProgressSettingsDto {
  @ApiProperty({
    required: false,
    minimum: 5,
    maximum: 180,
    description: 'Daily goal in minutes',
  })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(180)
  dailyGoalMinutes?: number;
}
