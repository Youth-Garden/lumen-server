import { ApiProperty } from '@nestjs/swagger';
import { MemoryStageDto } from '../../../vocabulary/application/responses/vocabulary-overview.response.dto';

export class LearnerProgressResponseDto {
  @ApiProperty()
  currentStreak: number;

  @ApiProperty()
  longestStreak: number;

  @ApiProperty()
  totalXpEarned: number;

  @ApiProperty({ type: [MemoryStageDto] })
  memoryLevels: MemoryStageDto[];

  @ApiProperty({ description: 'Words to review now' })
  dueToday: number;

  @ApiProperty({
    type: [String],
    example: ['2026-12-24'],
    description: "Days with study in the last 30 days, in the learner's zone",
  })
  studyDays: string[];
}
