import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { DefaultScheduler, State } from 'ts-fsrs';
import { MemoryScheduler, toMemoryCardId } from '../memory-scheduler';
import { MEMORY_SCHEDULER_CONFIG } from '../memory-scheduler.config';
import {
  MemoryRating,
  MemoryStage,
  MemoryState,
  NEW_MEMORY_STATE,
  toMemoryLevel,
} from '../memory-state';

const DAY = 24 * 60 * 60 * 1000;
const START = new Date('2026-01-01T08:00:00.000Z');
const RATINGS = [
  MemoryRating.AGAIN,
  MemoryRating.HARD,
  MemoryRating.GOOD,
  MemoryRating.EASY,
];
const CARD_ID = toMemoryCardId('user', 'word');

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function pickReviewTime(state: MemoryState, random: () => number): Date {
  if (!state.dueAt || !state.lastReviewedAt) return START;
  const last = state.lastReviewedAt.getTime();
  const due = state.dueAt.getTime();
  const kind = random();
  if (kind < 0.25) return new Date(last + Math.floor(random() * DAY));
  if (kind < 0.5) {
    return new Date(last + Math.floor(random() * (due - last)));
  }
  if (kind < 0.75) return new Date(due);
  return new Date(due + Math.floor(random() * 90 * DAY));
}

describe('MemoryScheduler', () => {
  let scheduler: MemoryScheduler;
  let withoutFuzz: MemoryScheduler;

  beforeAll(async () => {
    scheduler = await MemoryScheduler.create();
    withoutFuzz = await MemoryScheduler.create({ enableFuzz: false });
  });

  it('should match the library exactly and order the ratings for 600 random histories', async () => {
    const library = await DefaultScheduler(MEMORY_SCHEDULER_CONFIG.settings);
    const mismatches: unknown[] = [];

    for (let seed = 1; seed <= 600; seed++) {
      const random = createRandom(seed);
      const cardId = toMemoryCardId('user', String(seed));
      const length = 1 + (seed % 30);
      let state: MemoryState = NEW_MEMORY_STATE;
      let card = library.newCard({ now: START, cardId });

      for (let step = 0; step < length; step++) {
        const now = pickReviewTime(state, random);
        const next = scheduler.getNextIntervals(cardId, state, now);
        const intervals = [next.again, next.hard, next.good, next.easy];
        if (intervals.some((value, i) => value < (intervals[i - 1] ?? 0))) {
          mismatches.push({ seed, step, intervals });
        }

        const rating = RATINGS[Math.floor(random() * 4)];
        state = scheduler.review(cardId, state, rating, now);
        card = library.review({ card, grade: rating, now }).card;
        const actual = {
          state: Object.values(MemoryStage).indexOf(state.stage),
          stability: state.stability,
          stabilityFast: state.stabilityFast,
          difficulty: state.difficulty,
          scheduledDays: state.intervalDays,
          dueAt: state.dueAt?.getTime(),
          lastReviewAt: state.lastReviewedAt?.getTime(),
          learningStep: state.learningStep,
          reps: state.reps,
          lapses: state.lapses,
        };
        const expected = {
          state: card.state,
          stability: card.stability,
          stabilityFast: card.stabilityFast,
          difficulty: card.difficulty,
          scheduledDays: card.scheduledDays,
          dueAt: card.dueAt.getTime(),
          lastReviewAt: card.lastReviewAt?.getTime(),
          learningStep: card.learningStep,
          reps: card.reps,
          lapses: card.lapses,
        };
        if (JSON.stringify(actual) !== JSON.stringify(expected)) {
          mismatches.push({ seed, step, actual, expected });
        }
      }
    }

    expect(mismatches).toEqual([]);
  });

  it('should use the library state numbers in stage order', () => {
    expect([State.New, State.Learning, State.Review, State.Relearning]).toEqual(
      [0, 1, 2, 3],
    );
  });

  it('should return the published intervals for a word rated Again and then Good on time', () => {
    let state = withoutFuzz.review(
      CARD_ID,
      NEW_MEMORY_STATE,
      MemoryRating.AGAIN,
      START,
    );
    const seconds = [Math.round(state.intervalDays * 86400)];
    const days: number[] = [];
    for (let i = 0; i < 6; i++) {
      state = withoutFuzz.review(
        CARD_ID,
        state,
        MemoryRating.GOOD,
        state.dueAt ?? START,
      );
      days.push(Number(state.intervalDays.toFixed(4)));
    }

    expect(seconds).toEqual([600]);
    expect(days).toEqual([1, 2, 4.8318, 14.3248, 38.7926, 99.2129]);
  });

  it('should give a longer interval to a word remembered 60 days late', () => {
    let state: MemoryState = NEW_MEMORY_STATE;
    let now = START;
    for (const rating of [1, 3, 3, 3]) {
      state = withoutFuzz.review(CARD_ID, state, rating, now);
      now = state.dueAt ?? now;
    }
    const review = (delay: number) =>
      withoutFuzz.review(
        CARD_ID,
        state,
        MemoryRating.GOOD,
        new Date(now.getTime() + delay),
      ).intervalDays;

    expect(review(0)).toBeCloseTo(14.32, 2);
    expect(review(60 * DAY)).toBeCloseTo(32.21, 2);
  });

  it('should not change the state it is given', () => {
    const state = Object.freeze(
      scheduler.review(CARD_ID, NEW_MEMORY_STATE, MemoryRating.GOOD, START),
    );
    const before = JSON.stringify(state);

    scheduler.review(CARD_ID, state, MemoryRating.EASY, new Date());

    expect(JSON.stringify(state)).toBe(before);
  });

  it('should return the recall chance only for learned words', () => {
    const learning = scheduler.review(
      CARD_ID,
      NEW_MEMORY_STATE,
      MemoryRating.AGAIN,
      START,
    );
    const learned = scheduler.review(
      CARD_ID,
      NEW_MEMORY_STATE,
      MemoryRating.EASY,
      START,
    );
    const chances = [0, 1, 30].map((days) =>
      scheduler.getRecallChance(
        learned,
        new Date(START.getTime() + days * DAY),
      ),
    );

    expect(scheduler.getRecallChance(NEW_MEMORY_STATE, START)).toBeNull();
    expect(scheduler.getRecallChance(learning, START)).toBeNull();
    expect(chances[0]).toBeCloseTo(1, 4);
    expect(chances[1]).toBeLessThan(1);
    expect(chances[2]).toBeLessThan(chances[1] ?? 0);
    expect(chances[2]).toBeGreaterThan(0);
  });

  it.each([
    [MemoryStage.NEW, 0, 0],
    [MemoryStage.LEARNING, 1, 0],
    [MemoryStage.RELEARNING, 40, 1],
    [MemoryStage.REVIEW, 0.99, 1],
    [MemoryStage.REVIEW, 1, 2],
    [MemoryStage.REVIEW, 2.99, 2],
    [MemoryStage.REVIEW, 3, 3],
    [MemoryStage.REVIEW, 6.99, 3],
    [MemoryStage.REVIEW, 7, 4],
    [MemoryStage.REVIEW, 29.99, 4],
    [MemoryStage.REVIEW, 30, 5],
  ])('should give stage %s with %d days level %d', (stage, days, level) => {
    expect(toMemoryLevel(stage, days)).toBe(level);
  });
});

describe('MEMORY_SCHEDULER_CONFIG', () => {
  // States and logs refer to a configuration by id. Never edit a hash here:
  // give the changed configuration a new id and add its hash.
  const KNOWN_CONFIGS: Record<string, string> = {
    'fsrs7-v1':
      '8144e2207d3a32284e615c41ea177a045ba3f1ef48f2a68cd9ba19327ce4400e',
  };

  it('should have a new id whenever a value changes', () => {
    const hash = createHash('sha256')
      .update(JSON.stringify(MEMORY_SCHEDULER_CONFIG))
      .digest('hex');

    expect(KNOWN_CONFIGS[MEMORY_SCHEDULER_CONFIG.id]).toBe(hash);
  });

  it('should list every value the installed library uses', async () => {
    const { settings, libraryVersion } = MEMORY_SCHEDULER_CONFIG;
    const { dependencies } = JSON.parse(
      readFileSync('package.json', 'utf8'),
    ) as {
      dependencies: Record<string, string>;
    };
    const { version, desiredRetention, ...values } = settings;
    const byDefault = await DefaultScheduler({ version });
    const configured = await DefaultScheduler(settings);

    expect(dependencies['ts-fsrs']).toBe(libraryVersion);
    expect(settings.weights).toEqual(byDefault.config.weights);
    expect(configured.config).toEqual({
      ...values,
      desiredRetention: {
        1: desiredRetention,
        2: desiredRetention,
        3: desiredRetention,
        4: desiredRetention,
      },
      fractionalDays: true,
      clearStatsOnForget: true,
    });
  });
});
