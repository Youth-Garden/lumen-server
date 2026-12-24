import { ApiProperty } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { WordMemoryResponseDto } from './word-memory.response.dto';

export class MemoryStageDto {
  @ApiProperty({ example: 1 })
  level: number;

  @ApiProperty({ example: 12 })
  count: number;
}

export class FrequentlyMissedWordDto {
  @ApiProperty()
  flashcardId: string;

  @ApiProperty()
  wordId: string;

  @ApiProperty()
  term: string;

  @ApiProperty({ type: String, nullable: true })
  partOfSpeech: string | null;

  @ApiProperty({ type: Object, nullable: true })
  definition: I18nString | null;

  @ApiProperty({ type: String, nullable: true })
  phonetic: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUsUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty({
    example: 25,
    minimum: 1,
    maximum: 100,
    description: 'Wrong answers divided by answers, in percent',
  })
  errorRate: number;

  @ApiProperty({ type: WordMemoryResponseDto })
  memory: WordMemoryResponseDto;
}

export class VocabularyOverviewResponseDto {
  @ApiProperty({ example: 313 })
  totalLearnedWords: number;

  @ApiProperty({ example: 42 })
  dueCount: number;

  @ApiProperty({ type: [MemoryStageDto] })
  memoryLevels: MemoryStageDto[];

  @ApiProperty({ type: [FrequentlyMissedWordDto] })
  frequentlyMissedWords: FrequentlyMissedWordDto[];
}
