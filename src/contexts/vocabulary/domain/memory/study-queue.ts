import {
  isMemoryDue,
  MemoryStage,
  type MemoryState,
  NEW_MEMORY_STATE,
} from './memory-state';
import type { StudySettings } from './study-settings';

export enum StudyMode {
  LEARN = 'LEARN',
  REVIEW = 'REVIEW',
  NEW = 'NEW',
  AHEAD = 'AHEAD',
}

export enum NewPausedReason {
  DAILY_LIMIT = 'DAILY_LIMIT',
  REVIEW_BACKLOG = 'REVIEW_BACKLOG',
}

export interface StartedWord {
  wordId: string;
  state: MemoryState;
  /** False when the word is outside the folder or topic being studied. */
  isInScope: boolean;
}

export interface StudyCounts {
  newWords: number;
  reviews: number;
}

export interface StudyQueueInput {
  mode: StudyMode;
  limit: number;
  newLimit: number | undefined;
  ignoreDailyLimits: boolean;
  startedWords: StartedWord[];
  /** Words of the scope that were never studied, in the order to offer. */
  newWordIds: string[];
  studiedToday: StudyCounts;
  settings: StudySettings;
  now: Date;
  endOfDay: Date;
  getRecallChance: (state: MemoryState) => number | null;
}

export interface StudyQueue {
  items: Array<{ wordId: string; state: MemoryState }>;
  summary: {
    dueCount: number;
    newCount: number;
    newToday: number;
    newPerDay: number;
    reviewsToday: number;
    reviewsPerDay: number;
    newPausedReason: NewPausedReason | null;
    isReviewLimitReached: boolean;
  };
}

export function planStudyQueue(input: StudyQueueInput): StudyQueue {
  const { mode, limit, settings, studiedToday, now, endOfDay } = input;
  const allDue = input.startedWords.filter(({ state }) =>
    isMemoryDue(state, now, endOfDay),
  );
  const due = allDue.filter(({ isInScope }) => isInScope);
  const newPausedReason = getNewPausedReason(input, allDue);

  const items = {
    [StudyMode.LEARN]: () => [
      ...orderDue(input, due),
      ...pickNew(input, newPausedReason, input.newLimit),
    ],
    [StudyMode.REVIEW]: () => orderDue(input, due),
    [StudyMode.NEW]: () => pickNew(input, newPausedReason),
    [StudyMode.AHEAD]: () =>
      input.startedWords
        .filter(
          (word) =>
            word.isInScope &&
            word.state.level > 0 &&
            !isMemoryDue(word.state, now, endOfDay),
        )
        .sort(compareDue),
  }[mode]();

  return {
    items: items
      .slice(0, limit)
      .map(({ wordId, state }) => ({ wordId, state })),
    summary: {
      dueCount: due.length,
      newCount: input.newWordIds.length,
      newToday: studiedToday.newWords,
      newPerDay: settings.newPerDay,
      reviewsToday: studiedToday.reviews,
      reviewsPerDay: settings.reviewsPerDay,
      newPausedReason,
      isReviewLimitReached: studiedToday.reviews >= settings.reviewsPerDay,
    },
  };
}

function getNewPausedReason(
  { ignoreDailyLimits, studiedToday, settings }: StudyQueueInput,
  allDue: StartedWord[],
): NewPausedReason | null {
  if (ignoreDailyLimits) return null;
  if (studiedToday.newWords >= settings.newPerDay) {
    return NewPausedReason.DAILY_LIMIT;
  }
  return allDue.filter(isInReview).length > settings.reviewsPerDay
    ? NewPausedReason.REVIEW_BACKLOG
    : null;
}

function orderDue(
  {
    ignoreDailyLimits,
    settings,
    studiedToday,
    getRecallChance,
  }: StudyQueueInput,
  due: StartedWord[],
): StartedWord[] {
  const learning = due.filter((word) => !isInReview(word)).sort(compareDue);
  const reviews = due
    .filter(isInReview)
    .map((word) => ({ word, chance: getRecallChance(word.state) ?? 0 }))
    .sort((a, b) => b.chance - a.chance || compareDue(a.word, b.word))
    .map(({ word }) => word);
  const remaining = ignoreDailyLimits
    ? reviews.length
    : Math.max(0, settings.reviewsPerDay - studiedToday.reviews);
  return [...learning, ...reviews.slice(0, remaining)];
}

function pickNew(
  { ignoreDailyLimits, settings, studiedToday, newWordIds }: StudyQueueInput,
  pausedReason: NewPausedReason | null,
  newLimit = newWordIds.length,
): Array<{ wordId: string; state: MemoryState }> {
  if (pausedReason) return [];
  const remaining = ignoreDailyLimits
    ? newLimit
    : Math.min(newLimit, settings.newPerDay - studiedToday.newWords);
  return newWordIds
    .slice(0, remaining)
    .map((wordId) => ({ wordId, state: NEW_MEMORY_STATE }));
}

const isInReview = ({ state }: StartedWord): boolean =>
  state.stage === MemoryStage.REVIEW;

function compareDue(a: StartedWord, b: StartedWord): number {
  const difference =
    (a.state.dueAt?.getTime() ?? 0) - (b.state.dueAt?.getTime() ?? 0);
  if (difference !== 0) return difference;
  return a.wordId < b.wordId ? -1 : 1;
}
