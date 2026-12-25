import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { StudyMode } from '../../domain/memory/study-queue';

const MAX_WORDS = 200;
const MAX_NEW_WORDS = 100;
const BOOLEANS = new Map<unknown, boolean>([
  ['true', true],
  ['false', false],
]);

export class StudyQueueDto {
  @ApiProperty({ enum: StudyMode })
  @IsEnum(StudyMode)
  mode: StudyMode;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf(
    ({ folderId, topic }: StudyQueueDto) =>
      folderId !== undefined || topic !== undefined,
  )
  @IsUUID()
  folderId?: string;

  @ApiPropertyOptional({ description: 'Topic id or name. Needs folderId.' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  topic?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_WORDS, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_WORDS)
  limit: number = 20;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: MAX_NEW_WORDS,
    description: 'Most new words with LEARN. Other modes ignore it.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_NEW_WORDS)
  newLimit?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => BOOLEANS.get(value) ?? value)
  @IsBoolean()
  ignoreDailyLimits: boolean = false;
}
