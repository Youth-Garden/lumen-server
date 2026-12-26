import { MemoryScheduler } from '../../../domain/memory/memory-scheduler';
import {
  MemoryStage,
  NEW_MEMORY_STATE,
  type MemoryState,
} from '../../../domain/memory/memory-state';
import { toWordMemory } from '../word-memory.response.dto';

const NOW = new Date('2026-05-04T10:00:00.000Z');
const END_OF_DAY = new Date('2026-05-05T00:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

const state = (change: Partial<MemoryState>): MemoryState => ({
  ...NEW_MEMORY_STATE,
  ...change,
});

describe('toWordMemory', () => {
  let scheduler: MemoryScheduler;

  beforeAll(async () => {
    scheduler = await MemoryScheduler.create();
  });

  it('should return null schedule fields for a new word', () => {
    expect(
      toWordMemory(scheduler, NEW_MEMORY_STATE, {
        now: NOW,
        endOfDay: END_OF_DAY,
      }),
    ).toEqual({
      stage: MemoryStage.NEW,
      level: 0,
      isDue: false,
      dueAt: null,
      lastReviewedAt: null,
      intervalDays: null,
      recallPercent: null,
    });
  });

  it('should mark a long-interval word due before the end of its due day', () => {
    const dueAt = new Date(END_OF_DAY.getTime() - 1000);
    const result = toWordMemory(
      scheduler,
      state({
        stage: MemoryStage.REVIEW,
        level: 3,
        stability: 5,
        stabilityFast: 5,
        difficulty: 5,
        intervalDays: 4,
        dueAt,
        lastReviewedAt: new Date(dueAt.getTime() - 4 * DAY),
      }),
      { now: NOW, endOfDay: END_OF_DAY },
    );

    expect(result).toMatchObject({
      stage: MemoryStage.REVIEW,
      level: 3,
      isDue: true,
      dueAt,
      intervalDays: 4,
    });
    expect(result.recallPercent).toBeGreaterThan(0);
    expect(result.recallPercent).toBeLessThanOrEqual(100);
  });

  it('should mark a short-interval word due only at its due time', () => {
    const learning = state({
      stage: MemoryStage.LEARNING,
      intervalDays: 10 / (24 * 60),
      dueAt: new Date(NOW.getTime() + 1000),
      lastReviewedAt: NOW,
    });

    expect(
      toWordMemory(scheduler, learning, { now: NOW, endOfDay: END_OF_DAY })
        .isDue,
    ).toBe(false);
    expect(
      toWordMemory(scheduler, learning, {
        now: new Date(NOW.getTime() + 1000),
        endOfDay: END_OF_DAY,
      }).isDue,
    ).toBe(true);
  });
});
