import {
  MemoryStage,
  type MemoryState,
  NEW_MEMORY_STATE,
} from '../memory-state';
import {
  NewPausedReason,
  planStudyQueue,
  type StartedWord,
  StudyMode,
  type StudyQueueInput,
} from '../study-queue';

const HOUR = 60 * 60 * 1000;
const NOW = new Date('2026-05-04T10:00:00.000Z');
const END_OF_DAY = new Date('2026-05-05T00:00:00.000Z');
const at = (time: Date, ms: number) => new Date(time.getTime() + ms);

const word = (
  wordId: string,
  dueAt: Date,
  change: Partial<MemoryState> = {},
  isInScope = true,
): StartedWord => ({
  wordId,
  isInScope,
  state: {
    ...NEW_MEMORY_STATE,
    stage: MemoryStage.REVIEW,
    level: 3,
    intervalDays: 4,
    stability: 1,
    dueAt,
    ...change,
  },
});
const learning = (wordId: string, dueAt: Date) =>
  word(wordId, dueAt, {
    stage: MemoryStage.LEARNING,
    level: 0,
    intervalDays: 10 / (24 * 60),
  });
const overdue = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    word(`due${index}`, at(NOW, -HOUR), { stability: index }),
  );

const plan = (input: Partial<StudyQueueInput>) => {
  const { items, summary } = planStudyQueue({
    mode: StudyMode.LEARN,
    limit: 200,
    newLimit: undefined,
    ignoreDailyLimits: false,
    startedWords: [],
    newWordIds: [],
    studiedToday: { newWords: 0, reviews: 0 },
    settings: { newPerDay: 10, reviewsPerDay: 100 },
    now: NOW,
    endOfDay: END_OF_DAY,
    getRecallChance: ({ stability }) => stability / 1000,
    ...input,
  });
  return { ids: items.map(({ wordId }) => wordId), summary };
};
const newWordIds = Array.from({ length: 30 }, (_, index) => `new${index}`);

describe('planStudyQueue', () => {
  it('should offer learning words, then reviews by recall, then new words', () => {
    const { ids, summary } = plan({
      startedWords: [
        word('low', at(NOW, -HOUR), { stability: 1 }),
        word('high', at(NOW, -HOUR), { stability: 9 }),
        learning('second', at(NOW, -HOUR)),
        learning('first', at(NOW, -2 * HOUR)),
      ],
      newWordIds: ['a', 'b'],
    });

    expect(ids).toEqual(['first', 'second', 'high', 'low', 'a', 'b']);
    expect(summary).toMatchObject({ dueCount: 4, newCount: 2 });
  });

  it('should offer long intervals from the start of the day and short ones on time', () => {
    const startedWords = [
      word('tonight', at(END_OF_DAY, -1)),
      word('tomorrow', END_OF_DAY),
      learning('ready', NOW),
      learning('soon', at(NOW, 1)),
    ];

    expect(plan({ startedWords }).ids).toEqual(['ready', 'tonight']);
  });

  it('should stop new words at the daily limit unless asked to go on', () => {
    const studiedToday = { newWords: 7, reviews: 0 };
    const reached = { studiedToday: { newWords: 10, reviews: 0 }, newWordIds };

    expect(plan({ studiedToday, newWordIds }).ids).toHaveLength(3);
    expect(plan(reached).ids).toEqual([]);
    expect(plan(reached).summary.newPausedReason).toBe(
      NewPausedReason.DAILY_LIMIT,
    );
    const more = plan({
      ...reached,
      mode: StudyMode.NEW,
      limit: 10,
      ignoreDailyLimits: true,
    });
    expect(more.ids).toHaveLength(10);
    expect(more.summary.newPausedReason).toBeNull();
  });

  it('should limit new words of a session without changing NEW', () => {
    expect(plan({ newWordIds, newLimit: 4 }).ids).toHaveLength(4);
    expect(plan({ newWordIds, newLimit: 0 }).ids).toEqual([]);
    expect(
      plan({ newWordIds, newLimit: 4, mode: StudyMode.NEW }).ids,
    ).toHaveLength(10);
  });

  it('should spread a backlog and pause new words', () => {
    const startedWords = overdue(300);
    const { ids, summary } = plan({ startedWords, newWordIds });

    expect(ids).toEqual(
      Array.from({ length: 100 }, (_, index) => `due${299 - index}`),
    );
    expect(summary).toMatchObject({
      dueCount: 300,
      newPausedReason: NewPausedReason.REVIEW_BACKLOG,
      isReviewLimitReached: false,
    });

    const anyway = { startedWords, newWordIds, ignoreDailyLimits: true };
    expect(plan({ ...anyway, mode: StudyMode.NEW, limit: 10 }).ids).toEqual(
      newWordIds.slice(0, 10),
    );
    expect(
      plan({ ...anyway, mode: StudyMode.REVIEW, limit: 20 }).ids,
    ).toHaveLength(20);
  });

  it('should offer new words again when the backlog is within the limit', () => {
    const { summary } = plan({ startedWords: overdue(100), newWordIds });

    expect(summary.newPausedReason).toBeNull();
  });

  it('should keep learning words when the review limit is reached', () => {
    const { ids, summary } = plan({
      startedWords: [...overdue(5), learning('again', NOW)],
      studiedToday: { newWords: 0, reviews: 100 },
    });

    expect(ids).toEqual(['again']);
    expect(summary.isReviewLimitReached).toBe(true);
  });

  it('should count the backlog everywhere but offer words of the scope only', () => {
    const { ids, summary } = plan({
      startedWords: [
        ...overdue(101).map((item) => ({ ...item, isInScope: false })),
        word('mine', NOW),
      ],
      newWordIds,
    });

    expect(ids).toEqual(['mine']);
    expect(summary).toMatchObject({
      dueCount: 1,
      newPausedReason: NewPausedReason.REVIEW_BACKLOG,
    });
  });

  it('should offer learned words that are not due, soonest first', () => {
    const { ids } = plan({
      mode: StudyMode.AHEAD,
      startedWords: [
        word('later', at(END_OF_DAY, 2 * HOUR)),
        word('sooner', at(END_OF_DAY, HOUR)),
        word('due', NOW),
        learning('learning', at(NOW, HOUR)),
      ],
      newWordIds,
    });

    expect(ids).toEqual(['sooner', 'later']);
  });
});
