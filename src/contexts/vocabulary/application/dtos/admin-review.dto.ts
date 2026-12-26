import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsEnum,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  AdminListDto,
  trimText,
} from '../../../../shared/presentation/dtos/admin-list.dto';
import {
  ReviewDecision,
  ReviewItemType,
  ReviewQueueStatus,
  ReviewReason,
} from '../../domain/review-content';
import { CefrLevel } from '../../domain/types/cefr-level';
import { NO_LEVEL } from '../ports/admin-word.repository';

const LEVELS = [...Object.values(CefrLevel), NO_LEVEL] as const;
const MAX_REVIEW_ITEMS = 300;

export class ListAdminReviewsDto extends AdminListDto {
  @ApiPropertyOptional({
    enum: ReviewQueueStatus,
    default: ReviewQueueStatus.AI_UNREVIEWED,
  })
  @IsOptional()
  @IsEnum(ReviewQueueStatus)
  status: ReviewQueueStatus = ReviewQueueStatus.AI_UNREVIEWED;

  @ApiPropertyOptional({ enum: LEVELS, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(LEVELS, { each: true })
  level?: (typeof LEVELS)[number][];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  folderId?: string;
}

export class ReviewSeenTextDto {
  @ApiProperty()
  @IsString()
  en: string;

  @ApiProperty()
  @IsString()
  vi: string;
}

export class SubmitReviewItemDto {
  @ApiProperty({ enum: ReviewItemType })
  @IsEnum(ReviewItemType)
  type: ReviewItemType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id: string;

  @ApiProperty({ type: ReviewSeenTextDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ReviewSeenTextDto)
  seen: ReviewSeenTextDto;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  vi?: string;
}

export class SubmitReviewsDto {
  @ApiProperty({ enum: ReviewDecision })
  @IsEnum(ReviewDecision)
  decision: ReviewDecision;

  @ApiPropertyOptional({ enum: ReviewReason })
  @ValidateIf(({ decision }: SubmitReviewsDto) => {
    return decision === ReviewDecision.REJECT;
  })
  @IsEnum(ReviewReason)
  reason?: ReviewReason;

  @ApiProperty({
    type: [SubmitReviewItemDto],
    minItems: 1,
    maxItems: MAX_REVIEW_ITEMS,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_REVIEW_ITEMS)
  @ArrayUnique(
    (item: SubmitReviewItemDto) =>
      `${item?.type ?? ''}:${String(item?.id ?? '').toLowerCase()}`,
  )
  @ValidateNested({ each: true })
  @Type(() => SubmitReviewItemDto)
  items: SubmitReviewItemDto[];
}
