import { addDays } from '../../../../shared/utils';
import { isMemoryDue, type MemoryState, type StudyTime } from './memory-state';

const FORECAST_DAYS = 7;

export interface ForecastDay {
  /** `YYYY-MM-DD` in the time zone of the learner. */
  date: string;
  dueCount: number;
}

/** Counts words by due day. Today holds exactly the words that are due now. */
export function forecastReviews(
  states: Pick<MemoryState, 'dueAt' | 'intervalDays'>[],
  time: StudyTime,
  toLocalDate: (time: Date) => string,
): ForecastDay[] {
  const today = toLocalDate(time.now);
  const counts = new Map(
    Array.from({ length: FORECAST_DAYS }, (_, day) => [addDays(today, day), 0]),
  );
  for (const state of states) {
    const isDue = isMemoryDue(state, time);
    if (!isDue && (!state.dueAt || state.dueAt < time.endOfDay)) continue;
    const date = isDue || !state.dueAt ? today : toLocalDate(state.dueAt);
    const count = counts.get(date);
    if (count !== undefined) counts.set(date, count + 1);
  }
  return [...counts].map(([date, dueCount]) => ({ date, dueCount }));
}
