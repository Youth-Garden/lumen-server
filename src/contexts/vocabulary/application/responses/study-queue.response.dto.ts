import { ApiProperty } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import {
  NewPausedReason,
  type StudyQueue,
} from '../../domain/memory/study-queue';
import { WordDefinitionResponseDto } from './word-definition.response.dto';
import {
  NextIntervalsResponseDto,
  WordMemoryResponseDto,
} from './word-memory.response.dto';

export class StudyCardDto {
  @ApiProperty()
  wordId: string;

  @ApiProperty()
  flashcardId: string;

  @ApiProperty()
  folderId: string;

  @ApiProperty({ type: Object })
  folderName: I18nString;

  @ApiProperty({ type: Object, nullable: true })
  topic: I18nString | null;

  @ApiProperty()
  term: string;

  @ApiProperty({ type: String, nullable: true })
  phonetic: string | null;

  @ApiProperty({ type: String, nullable: true })
  phoneticUs: string | null;

  @ApiProperty({ type: String, nullable: true })
  phoneticUk: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUsUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUkUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  cefrLevel: string | null;

  @ApiProperty()
  cefrLevelEstimated: boolean;

  @ApiProperty({ type: [WordDefinitionResponseDto] })
  definitions: WordDefinitionResponseDto[];
}

export class StudyWordDto extends StudyCardDto {
  @ApiProperty({ type: WordMemoryResponseDto })
  memory: WordMemoryResponseDto;

  @ApiProperty({ type: NextIntervalsResponseDto })
  nextIntervals: NextIntervalsResponseDto;
}

type Summary = StudyQueue['summary'];

export class StudyQueueSummaryDto implements Summary {
  @ApiProperty({ description: 'All due words in this scope, before limits' })
  dueCount: number;

  @ApiProperty({ description: 'New words in this scope, before limits' })
  newCount: number;

  @ApiProperty({ description: 'New words started today, in all folders' })
  newToday: number;

  @ApiProperty()
  newPerDay: number;

  @ApiProperty({ description: 'Words reviewed today, in all folders' })
  reviewsToday: number;

  @ApiProperty()
  reviewsPerDay: number;

  @ApiProperty({ enum: NewPausedReason, nullable: true })
  newPausedReason: NewPausedReason | null;

  @ApiProperty()
  isReviewLimitReached: boolean;
}

export class StudyQueueResponseDto {
  @ApiProperty({ type: [StudyWordDto] })
  items: StudyWordDto[];

  @ApiProperty({ type: StudyQueueSummaryDto })
  summary: StudyQueueSummaryDto;
}
