import { ApiProperty } from '@nestjs/swagger';
import type { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import {
  isMemoryDue,
  MemoryStage,
  type MemoryState,
  type NextIntervals,
} from '../../domain/memory/memory-state';
import type { LearnerCalendar } from '../ports/learner-calendar';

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
  calendar: LearnerCalendar,
  state: MemoryState,
  now: Date,
): WordMemoryResponseDto {
  const recallChance = scheduler.getRecallChance(state, now);
  return {
    stage: state.stage,
    level: state.level,
    isDue: isMemoryDue(state, now, calendar.getEndOfDay(now)),
    dueAt: state.dueAt,
    lastReviewedAt: state.lastReviewedAt,
    intervalDays: state.stage === MemoryStage.NEW ? null : state.intervalDays,
    recallPercent:
      recallChance === null ? null : Math.round(recallChance * 100),
  };
}
