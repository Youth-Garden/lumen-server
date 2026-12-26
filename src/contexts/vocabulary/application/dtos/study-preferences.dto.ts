import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDefined,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  MAX_DAILY_GOAL_MINUTES,
  MIN_DAILY_GOAL_MINUTES,
} from '../../domain/study-preferences';
import { CefrLevel } from '../../domain/types/cefr-level';

export class UpdateStudyPreferencesDto {
  @ApiProperty({ enum: CefrLevel, nullable: true })
  @IsDefined()
  @ValidateIf(({ level }: UpdateStudyPreferencesDto) => level !== null)
  @IsEnum(CefrLevel)
  level: CefrLevel | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  @IsDefined()
  @ValidateIf(
    ({ currentFolderId }: UpdateStudyPreferencesDto) =>
      currentFolderId !== null,
  )
  @IsUUID()
  currentFolderId: string | null;
}

export class ListStudySuggestionsDto {
  @ApiPropertyOptional({ enum: CefrLevel })
  @IsOptional()
  @IsEnum(CefrLevel)
  level?: CefrLevel;
}

export class CompleteOnboardingDto {
  @ApiProperty({ enum: CefrLevel, nullable: true })
  @IsDefined()
  @ValidateIf(({ level }: CompleteOnboardingDto) => level !== null)
  @IsEnum(CefrLevel)
  level: CefrLevel | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  @IsDefined()
  @ValidateIf(({ folderId }: CompleteOnboardingDto) => folderId !== null)
  @IsUUID()
  folderId: string | null;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsInt()
  @Min(0)
  @Max(100)
  newPerDay: number;

  @ApiProperty({
    minimum: MIN_DAILY_GOAL_MINUTES,
    maximum: MAX_DAILY_GOAL_MINUTES,
  })
  @IsInt()
  @Min(MIN_DAILY_GOAL_MINUTES)
  @Max(MAX_DAILY_GOAL_MINUTES)
  dailyGoalMinutes: number;
}
