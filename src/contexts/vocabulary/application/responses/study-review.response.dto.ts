import { ApiProperty } from '@nestjs/swagger';
import {
  NextIntervalsResponseDto,
  WordMemoryResponseDto,
} from './word-memory.response.dto';

export enum ReviewOutcome {
  APPLIED = 'APPLIED',
  DUPLICATE = 'DUPLICATE',
  SKIPPED = 'SKIPPED',
}

export enum SkipReason {
  WORD_NOT_AVAILABLE = 'WORD_NOT_AVAILABLE',
  ALREADY_STARTED = 'ALREADY_STARTED',
}

export class ResetWordResponseDto {
  @ApiProperty()
  wordId: string;

  @ApiProperty({ type: WordMemoryResponseDto })
  memory: WordMemoryResponseDto;
}

export class UndoReviewResponseDto extends ResetWordResponseDto {
  @ApiProperty({ type: NextIntervalsResponseDto })
  nextIntervals: NextIntervalsResponseDto;
}

export class ReviewResultDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  wordId: string;

  @ApiProperty({ enum: ReviewOutcome })
  outcome: ReviewOutcome;

  @ApiProperty({ enum: SkipReason, nullable: true })
  reason: SkipReason | null;

  @ApiProperty({ type: WordMemoryResponseDto, nullable: true })
  memory: WordMemoryResponseDto | null;

  @ApiProperty({ type: NextIntervalsResponseDto, nullable: true })
  nextIntervals: NextIntervalsResponseDto | null;
}

export class RecordReviewsResponseDto {
  @ApiProperty({ type: [ReviewResultDto] })
  results: ReviewResultDto[];
}
