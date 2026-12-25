import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import {
  STUDY_SETTINGS_LIMITS,
  type StudySettings,
} from '../../domain/memory/study-settings';

const { newPerDay, reviewsPerDay } = STUDY_SETTINGS_LIMITS;

export class StudySettingsDto implements StudySettings {
  @ApiProperty({ minimum: newPerDay.min, maximum: newPerDay.max })
  @IsInt()
  @Min(newPerDay.min)
  @Max(newPerDay.max)
  newPerDay: number;

  @ApiProperty({ minimum: reviewsPerDay.min, maximum: reviewsPerDay.max })
  @IsInt()
  @Min(reviewsPerDay.min)
  @Max(reviewsPerDay.max)
  reviewsPerDay: number;
}
