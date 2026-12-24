import { ApiProperty } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { TokenStatus } from '../../domain/dictation-scoring';

export class DictationTokenResponseDto {
  @ApiProperty({ enum: TokenStatus })
  status: TokenStatus;

  @ApiProperty({ type: String, nullable: true })
  expected: string | null;

  @ApiProperty({ type: String, nullable: true })
  typed: string | null;
}

export class DictationSentenceResultResponseDto {
  @ApiProperty({ format: 'uuid' })
  transcriptId: string;

  @ApiProperty()
  sequenceNumber: number;

  @ApiProperty({ description: 'As typed, empty when not sent' })
  userInput: string;

  @ApiProperty({ type: Object })
  text: I18nString;

  @ApiProperty({ minimum: 0, maximum: 100 })
  score: number;

  @ApiProperty()
  isCorrect: boolean;

  @ApiProperty({ type: [DictationTokenResponseDto] })
  tokens: DictationTokenResponseDto[];
}

export class DictationResultResponseDto {
  @ApiProperty({ format: 'uuid' })
  materialId: string;

  @ApiProperty({ minimum: 0, maximum: 100 })
  score: number;

  @ApiProperty({ description: 'Includes this attempt' })
  bestScore: number;

  @ApiProperty()
  correctCount: number;

  @ApiProperty()
  sentenceCount: number;

  @ApiProperty()
  xpEarned: number;

  @ApiProperty()
  alreadyRewardedToday: boolean;

  @ApiProperty({ type: [DictationSentenceResultResponseDto] })
  results: DictationSentenceResultResponseDto[];
}
