import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsNotEmpty, IsString, ValidateIf } from 'class-validator';
import { CreateVocabularyWordDto } from './create-vocabulary-word.dto';

export class UpdateVocabularyWordDto extends PartialType(
  OmitType(CreateVocabularyWordDto, ['term']),
) {
  @ApiPropertyOptional({ example: 'apple' })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  term?: string;
}
