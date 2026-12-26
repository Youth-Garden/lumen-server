import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { BaseFilterDto } from '../../../../shared/presentation/dtos/pagination.dto';
import {
  WORD_SORT_FIELDS,
  type WordSortField,
} from '../../domain/repositories/vocabulary-word.repository.interface';

export class ListWordsFilterDto extends BaseFilterDto {
  @ApiPropertyOptional({ enum: WORD_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(WORD_SORT_FIELDS)
  sortBy?: WordSortField = 'createdAt';

  @ApiPropertyOptional({ description: 'Filter by CEFR Level (e.g., A1, B2)' })
  @IsOptional()
  @IsString()
  cefrLevel?: string;

  @ApiPropertyOptional({
    description: 'Filter by Part of Speech (e.g., noun, verb)',
  })
  @IsOptional()
  @IsString()
  partOfSpeech?: string;
}
