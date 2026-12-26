import { ApiProperty } from '@nestjs/swagger';

export class MaskedCountDto {
  @ApiProperty({ nullable: true })
  value: number | null;

  @ApiProperty()
  isSmall: boolean;
}

export class LearnerAnalyticsTotalsDto {
  @ApiProperty({ type: MaskedCountDto })
  newLearners: MaskedCountDto;

  @ApiProperty({ type: MaskedCountDto })
  activeLearners: MaskedCountDto;

  @ApiProperty()
  wordsStarted: number;

  @ApiProperty()
  wordsReviewed: number;
}

export class LearnerAnalyticsDailyDto extends LearnerAnalyticsTotalsDto {
  @ApiProperty({ example: '2026-12-25' })
  date: string;
}

export class LearnerAnalyticsResponseDto {
  @ApiProperty({ type: LearnerAnalyticsTotalsDto })
  totals: LearnerAnalyticsTotalsDto;

  @ApiProperty({ type: LearnerAnalyticsTotalsDto })
  previousTotals: LearnerAnalyticsTotalsDto;

  @ApiProperty({ type: [LearnerAnalyticsDailyDto] })
  daily: LearnerAnalyticsDailyDto[];
}
