import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { trimText } from '../../../../shared/presentation/dtos/admin-list.dto';
import {
  MAX_PHONETIC_LENGTH,
  type PronunciationFields,
} from '../../domain/definition-pronunciation';
import type {
  DefinitionInput,
  ExampleInput,
  TextInput,
  WordInput,
} from '../../domain/edit-word';
import { CefrLevel } from '../../domain/types/cefr-level';
import { PartOfSpeech } from '../../domain/types/part-of-speech';
import { MAX_TERM_LENGTH, normalizeTerm } from '../../domain/word-term';

const MAX_URL_LENGTH = 500;

const toTerm = (value: unknown): unknown =>
  typeof value === 'string' ? normalizeTerm(value) : value;
const toLowerCase = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.toLowerCase() : value;

const IsNullable = () => ValidateIf((_, value) => value !== null);
const IsPresent = () => ValidateIf((_, value) => value !== undefined);
const IsTermList = () =>
  applyDecorators(
    IsPresent(),
    Transform(({ value }: { value: unknown }) =>
      Array.isArray(value) ? value.map(toTerm) : value,
    ),
    IsArray(),
    ArrayMaxSize(20),
    ArrayUnique((term: unknown) => String(term).toLowerCase()),
    IsString({ each: true }),
    Length(1, MAX_TERM_LENGTH, { each: true }),
  );

class DefinitionTextDto implements TextInput {
  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trimText)
  @IsString()
  @Length(1, 1000)
  en: string;

  @ApiProperty({
    maxLength: 1000,
    description: 'Empty only where the stored text is empty',
  })
  @Transform(trimText)
  @IsString()
  @MaxLength(1000)
  vi: string;
}

class ExampleTextDto implements TextInput {
  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(trimText)
  @IsString()
  @Length(1, 500)
  en: string;

  @ApiProperty({
    maxLength: 500,
    description: 'Empty only where the stored text is empty',
  })
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  vi: string;
}

class SaveExampleDto implements ExampleInput {
  @ApiPropertyOptional({ format: 'uuid', description: 'Left out when new' })
  @IsOptional()
  @Transform(toLowerCase)
  @IsUUID()
  id?: string;

  @ApiProperty({ type: ExampleTextDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ExampleTextDto)
  sentence: ExampleTextDto;
}

class SavePronunciationDto implements PronunciationFields {
  @ApiProperty({ type: String, nullable: true, maxLength: MAX_PHONETIC_LENGTH })
  @IsNullable()
  @IsString()
  @Length(1, MAX_PHONETIC_LENGTH)
  phoneticUs: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: MAX_PHONETIC_LENGTH })
  @IsNullable()
  @IsString()
  @Length(1, MAX_PHONETIC_LENGTH)
  phoneticUk: string | null;

  @ApiProperty({ type: String, nullable: true })
  @IsNullable()
  @IsString()
  @Length(1, MAX_URL_LENGTH)
  audioUsUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  @IsNullable()
  @IsString()
  @Length(1, MAX_URL_LENGTH)
  audioUkUrl: string | null;
}

class SaveDefinitionDto implements DefinitionInput {
  @ApiPropertyOptional({ format: 'uuid', description: 'Left out when new' })
  @IsOptional()
  @Transform(toLowerCase)
  @IsUUID()
  id?: string;

  @ApiProperty({ enum: PartOfSpeech })
  @IsEnum(PartOfSpeech)
  partOfSpeech: PartOfSpeech;

  @ApiProperty({ type: DefinitionTextDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => DefinitionTextDto)
  definition: DefinitionTextDto;

  @ApiPropertyOptional({
    type: SavePronunciationDto,
    nullable: true,
    description:
      'Only when this meaning sounds different from the word. Not allowed on the first definition. Kept when left out.',
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SavePronunciationDto)
  pronunciation?: SavePronunciationDto | null;

  @ApiPropertyOptional({ type: [String], maxItems: 20 })
  @IsTermList()
  synonyms?: string[];

  @ApiPropertyOptional({ type: [String], maxItems: 20 })
  @IsTermList()
  antonyms?: string[];

  @ApiPropertyOptional({ type: [SaveExampleDto], maxItems: 10 })
  @IsPresent()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SaveExampleDto)
  examples?: SaveExampleDto[];
}

/** Optional fields that are left out keep their value. */
export class SaveWordDto implements WordInput {
  @ApiProperty({ minLength: 1, maxLength: MAX_TERM_LENGTH })
  @Transform(({ value }: { value: unknown }) => toTerm(value))
  @IsString()
  @Length(1, MAX_TERM_LENGTH)
  term: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(1, MAX_PHONETIC_LENGTH)
  phoneticUs?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(1, MAX_PHONETIC_LENGTH)
  phoneticUk?: string | null;

  @ApiPropertyOptional({ enum: CefrLevel, nullable: true })
  @IsOptional()
  @IsEnum(CefrLevel)
  cefrLevel?: CefrLevel | null;

  @ApiPropertyOptional({ description: 'Removes the mark of an estimate' })
  @IsPresent()
  @IsBoolean()
  confirmCefrLevel?: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(1, MAX_URL_LENGTH)
  imageUrl?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(1, MAX_URL_LENGTH)
  audioUsUrl?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(1, MAX_URL_LENGTH)
  audioUkUrl?: string | null;

  @ApiProperty({ type: [SaveDefinitionDto], minItems: 1, maxItems: 20 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SaveDefinitionDto)
  definitions: SaveDefinitionDto[];
}

export class UpdateWordDto extends SaveWordDto {
  @ApiProperty({
    minimum: 1,
    description: 'The version this edit started from',
  })
  @IsInt()
  @Min(1)
  version: number;
}
