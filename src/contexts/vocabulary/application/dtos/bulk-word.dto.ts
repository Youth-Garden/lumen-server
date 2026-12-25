import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsEnum,
  IsInt,
  IsObject,
  IsUUID,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { CefrLevel } from '../../domain/types/cefr-level';
import { WordSelectionDto } from './admin-word-filter.dto';

const MAX_DELETE_IDS = 100;

export class SetWordLevelDto {
  @ApiProperty({ type: WordSelectionDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => WordSelectionDto)
  selection: WordSelectionDto;

  @ApiProperty({ enum: CefrLevel, nullable: true })
  @ValidateIf(({ cefrLevel }: SetWordLevelDto) => cefrLevel !== null)
  @IsEnum(CefrLevel)
  cefrLevel: CefrLevel | null;
}

export class BulkWordImpactDto {
  @ApiProperty({ type: [String], minItems: 1, maxItems: MAX_DELETE_IDS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_DELETE_IDS)
  @ArrayUnique((id: unknown) => String(id).toLowerCase())
  @IsUUID(undefined, { each: true })
  ids: string[];
}

export class BulkDeleteWordsDto extends BulkWordImpactDto {
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  expectedLearners: number;
}
