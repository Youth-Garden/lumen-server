import {
  IsString,
  IsOptional,
  ValidateNested,
  IsArray,
  IsNotEmpty,
  IsObject,
  Length,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  MAX_PHONETIC_LENGTH,
  type PronunciationFields,
} from '../../domain/definition-pronunciation';
import { MAX_TERM_LENGTH, normalizeTerm } from '../../domain/word-term';

export class CreateVocabularyExampleDto {
  @ApiProperty({ example: 'This is an example sentence.' })
  @IsString()
  @IsNotEmpty()
  sentenceEn: string;

  @ApiProperty({ example: 'Đây là một câu ví dụ.' })
  @IsString()
  @IsNotEmpty()
  translationVi: string;
}

const isNotNull = (_: object, value: unknown) => value !== null;

export class DefinitionPronunciationDto implements PronunciationFields {
  @ApiProperty({
    type: String,
    nullable: true,
    example: '/əbˈdʒɛkt/',
    maxLength: MAX_PHONETIC_LENGTH,
  })
  @ValidateIf(isNotNull)
  @IsString()
  @Length(1, MAX_PHONETIC_LENGTH)
  phoneticUs: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '/əbˈdʒɛkt/',
    maxLength: MAX_PHONETIC_LENGTH,
  })
  @ValidateIf(isNotNull)
  @IsString()
  @Length(1, MAX_PHONETIC_LENGTH)
  phoneticUk: string | null;

  @ApiProperty({ type: String, nullable: true })
  @ValidateIf(isNotNull)
  @IsString()
  @IsNotEmpty()
  audioUsUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  @ValidateIf(isNotNull)
  @IsString()
  @IsNotEmpty()
  audioUkUrl: string | null;
}

export class CreateVocabularyDefinitionDto {
  @ApiProperty({ example: 'noun' })
  @IsString()
  @IsNotEmpty()
  partOfSpeech: string;

  @ApiProperty({
    example:
      'A word used to identify any of a class of people, places, or things.',
  })
  @IsString()
  @IsNotEmpty()
  definitionEn: string;

  @ApiProperty({ example: 'Danh từ' })
  @IsString()
  @IsNotEmpty()
  translationVi: string;

  @ApiPropertyOptional({
    type: DefinitionPronunciationDto,
    nullable: true,
    description:
      'Only when this meaning sounds different from the word. Not allowed on the first definition.',
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => DefinitionPronunciationDto)
  pronunciation?: DefinitionPronunciationDto | null;

  @ApiProperty({ type: [CreateVocabularyExampleDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateVocabularyExampleDto)
  examples: CreateVocabularyExampleDto[];
}

export class CreateVocabularyWordDto {
  @ApiProperty({ example: 'apple', minLength: 1, maxLength: MAX_TERM_LENGTH })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeTerm(value) : value,
  )
  @IsString()
  @Length(1, MAX_TERM_LENGTH)
  term: string;

  @ApiPropertyOptional({ example: '/ˈæpəl/' })
  @IsString()
  @IsOptional()
  phonetic: string | null;

  @ApiPropertyOptional({ example: '/ˈæpəl/' })
  @IsString()
  @IsOptional()
  phoneticUs?: string | null;

  @ApiPropertyOptional({ example: '/ˈæp.əl/' })
  @IsString()
  @IsOptional()
  phoneticUk?: string | null;

  @ApiPropertyOptional({ example: 'https://audio.com/apple.mp3' })
  @IsString()
  @IsOptional()
  audioUrl: string | null;

  @ApiPropertyOptional({ example: 'https://audio.com/apple-us.mp3' })
  @IsString()
  @IsOptional()
  audioUsUrl?: string | null;

  @ApiPropertyOptional({ example: 'https://audio.com/apple-uk.mp3' })
  @IsString()
  @IsOptional()
  audioUkUrl?: string | null;

  @IsString()
  @IsOptional()
  cefrLevel: string | null;

  @ApiProperty({ type: [CreateVocabularyDefinitionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateVocabularyDefinitionDto)
  definitions: CreateVocabularyDefinitionDto[];
}
