import { ApiProperty } from '@nestjs/swagger';
import type { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import {
  isMemoryDue,
  MemoryStage,
  type MemoryState,
  type NextIntervals,
  type StudyTime,
} from '../../domain/memory/memory-state';

export class WordMemoryResponseDto {
  @ApiProperty({ enum: MemoryStage })
  stage: MemoryStage;

  @ApiProperty({ minimum: 0, maximum: 5 })
  level: number;

  @ApiProperty()
  isDue: boolean;

  @ApiProperty({ type: Date, nullable: true })
  dueAt: Date | null;

  @ApiProperty({ type: Date, nullable: true })
  lastReviewedAt: Date | null;

  @ApiProperty({ type: Number, nullable: true })
  intervalDays: number | null;

  @ApiProperty({ type: Number, nullable: true, minimum: 0, maximum: 100 })
  recallPercent: number | null;
}

export class NextIntervalsResponseDto implements NextIntervals {
  @ApiProperty({ description: 'Seconds until the next review' })
  again: number;

  @ApiProperty()
  hard: number;

  @ApiProperty()
  good: number;

  @ApiProperty()
  easy: number;
}

export function toWordMemory(
  scheduler: MemoryScheduler,
  state: MemoryState,
  time: StudyTime,
): WordMemoryResponseDto {
  const recallChance = scheduler.getRecallChance(state, time.now);
  return {
    stage: state.stage,
    level: state.level,
    isDue: isMemoryDue(state, time),
    dueAt: state.dueAt,
    lastReviewedAt: state.lastReviewedAt,
    intervalDays: state.stage === MemoryStage.NEW ? null : state.intervalDays,
    recallPercent:
      recallChance === null ? null : Math.round(recallChance * 100),
  };
}
