import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsEnum,
  IsObject,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { CefrLevel } from '../../domain/types/cefr-level';
import { WordSelectionDto } from './admin-word-filter.dto';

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
