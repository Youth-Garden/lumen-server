import { ApiProperty } from '@nestjs/swagger';
import {
  Locale,
  type I18nString,
} from '../../../../shared/domain/types/translation.type';
import {
  type DefinitionPronunciation,
  type PronunciationFields,
  pickPronunciationFields,
} from '../../domain/definition-pronunciation';
import { TranslationStatus } from '../../../../shared/constants/enums';
import { type ExampleAttribution } from '../../domain/types/word-source.type';

export class ExampleAttributionResponseDto {
  @ApiProperty()
  source: string;

  @ApiProperty({ type: String, nullable: true })
  sourceRef: string | null;

  @ApiProperty({ type: String, nullable: true })
  author: string | null;

  @ApiProperty({ type: String, nullable: true })
  license: string | null;

  @ApiProperty({ type: String, nullable: true })
  translationRef: string | null;

  @ApiProperty({ type: String, nullable: true })
  translationAuthor: string | null;
}

export class WordExampleResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: Object })
  sentence: I18nString;

  @ApiProperty()
  orderIndex: number;

  @ApiProperty({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty({ type: ExampleAttributionResponseDto, nullable: true })
  attribution: ExampleAttributionResponseDto | null;
}

export class DefinitionPronunciationResponseDto implements PronunciationFields {
  @ApiProperty({ type: String, nullable: true })
  phoneticUs: string | null;

  @ApiProperty({ type: String, nullable: true })
  phoneticUk: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUsUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUkUrl: string | null;
}

export class WordDefinitionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  partOfSpeech: string;

  @ApiProperty({ type: Object })
  definition: I18nString;

  @ApiProperty()
  orderIndex: number;

  @ApiProperty({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty({
    type: DefinitionPronunciationResponseDto,
    nullable: true,
    description: 'Set only when this meaning sounds different from the word.',
  })
  pronunciation: DefinitionPronunciationResponseDto | null;

  @ApiProperty({ type: [WordExampleResponseDto] })
  examples: WordExampleResponseDto[];
}

interface ExampleSource {
  id: string;
  sentence: I18nString;
  orderIndex: number;
  translationStatus: TranslationStatus | null;
  source: string | null;
  sourceRef: string | null;
  attribution: ExampleAttribution | null;
}

interface DefinitionSource {
  id: string;
  partOfSpeech: string;
  definition: I18nString;
  orderIndex: number;
  translationStatus: TranslationStatus | null;
  pronunciation: DefinitionPronunciation | null;
  examples: ExampleSource[];
}

export function sortByOrderIndex<T extends { id: string; orderIndex: number }>(
  items: T[],
): T[] {
  return [...items].sort(
    (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
  );
}

export function toWordDefinition(
  definition: DefinitionSource,
): WordDefinitionResponseDto {
  const text: I18nString =
    definition.translationStatus === TranslationStatus.AI_REJECTED
      ? { ...definition.definition, [Locale.VI]: '' }
      : definition.definition;
  const visibleExamples = definition.examples.filter(
    (example) => example.translationStatus !== TranslationStatus.AI_REJECTED,
  );
  return {
    id: definition.id,
    partOfSpeech: definition.partOfSpeech,
    definition: text,
    orderIndex: definition.orderIndex,
    translationStatus: definition.translationStatus,
    pronunciation:
      definition.pronunciation &&
      pickPronunciationFields(definition.pronunciation),
    examples: sortByOrderIndex(visibleExamples).map(toWordExample),
  };
}

function toWordExample(example: ExampleSource): WordExampleResponseDto {
  return {
    id: example.id,
    sentence: example.sentence,
    orderIndex: example.orderIndex,
    translationStatus: example.translationStatus,
    attribution: toAttribution(example),
  };
}

function toAttribution(
  example: ExampleSource,
): ExampleAttributionResponseDto | null {
  if (!example.source) return null;
  return {
    source: example.source,
    sourceRef: example.sourceRef,
    author: example.attribution?.author ?? null,
    license: example.attribution?.license ?? null,
    translationRef: example.attribution?.translationRef ?? null,
    translationAuthor: example.attribution?.translationAuthor ?? null,
  };
}
