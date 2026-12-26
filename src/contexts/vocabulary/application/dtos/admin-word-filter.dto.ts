import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { TranslationStatus } from '../../../../shared/constants/enums';
import { invalidField } from '../../../../shared/domain/exceptions';
import {
  AdminListDto,
  trimText,
} from '../../../../shared/presentation/dtos/admin-list.dto';
import { CefrLevel } from '../../domain/types/cefr-level';
import {
  ADMIN_WORD_SORTS,
  type AdminWordFilter,
  type AdminWordSort,
  MissingItem,
  NO_LEVEL,
  type WordSelection,
} from '../ports/admin-word.repository';

const LEVELS = [...Object.values(CefrLevel), NO_LEVEL] as const;
const MAX_SELECTED_IDS = 500;

export class AdminWordFilterDto implements AdminWordFilter {
  @ApiPropertyOptional({
    description: 'Part of the word or of a Vietnamese meaning',
    maxLength: 100,
  })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: LEVELS, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(LEVELS, { each: true })
  level?: (typeof LEVELS)[number][];

  @ApiPropertyOptional({ enum: TranslationStatus, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(TranslationStatus, { each: true })
  status?: TranslationStatus[];

  @ApiPropertyOptional({ enum: MissingItem, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(MissingItem, { each: true })
  missing?: MissingItem[];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  folderId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  topicId?: string;
}

export class ListAdminWordsDto extends IntersectionType(
  AdminWordFilterDto,
  AdminListDto,
) {
  @ApiPropertyOptional({ enum: ADMIN_WORD_SORTS, default: 'term' })
  @IsOptional()
  @IsIn(ADMIN_WORD_SORTS)
  sort: AdminWordSort = 'term';
}

/** Either `ids`, or `filter` with `expectedTotal`. */
export class WordSelectionDto {
  @ApiPropertyOptional({ type: [String], maxItems: MAX_SELECTED_IDS })
  @ValidateIf(({ ids, filter }: WordSelectionDto) => Boolean(ids ?? !filter))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SELECTED_IDS)
  @ArrayUnique((id: unknown) => String(id).toLowerCase())
  @IsUUID(undefined, { each: true })
  ids?: string[];

  @ApiPropertyOptional({ type: AdminWordFilterDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AdminWordFilterDto)
  filter?: AdminWordFilterDto;

  @ApiPropertyOptional()
  @ValidateIf(({ filter }: WordSelectionDto) => Boolean(filter))
  @IsInt()
  @Min(1)
  expectedTotal?: number;
}

export function toWordSelection({
  ids,
  filter,
  expectedTotal,
}: WordSelectionDto): WordSelection {
  if (ids && !filter) return { ids };
  if (!ids && filter && expectedTotal) return { filter, expectedTotal };
  throw invalidField('must have either ids or a filter', 'selection');
}
