import type { MemoryState } from '../../domain/memory/memory-state';
import type { MemoryStateEntity } from '../entities/memory-state.entity';

export function toMemoryState(entity: MemoryStateEntity): MemoryState {
  const {
    stage,
    stability,
    stabilityFast,
    difficulty,
    intervalDays,
    dueAt,
    lastReviewedAt,
    learningStep,
    reps,
    lapses,
    level,
  } = entity;
  return {
    stage,
    stability,
    stabilityFast,
    difficulty,
    intervalDays,
    dueAt,
    lastReviewedAt,
    learningStep,
    reps,
    lapses,
    level,
  };
}
