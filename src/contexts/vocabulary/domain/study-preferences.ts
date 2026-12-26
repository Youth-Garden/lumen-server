import { CefrLevel } from './types/cefr-level';

export const MAX_SUGGESTIONS = 3;
export const MIN_DAILY_GOAL_MINUTES = 5;
export const MAX_DAILY_GOAL_MINUTES = 180;

const CEFR_ORDER: Record<CefrLevel, number> = {
  [CefrLevel.A1]: 1,
  [CefrLevel.A2]: 2,
  [CefrLevel.B1]: 3,
  [CefrLevel.B2]: 4,
  [CefrLevel.C1]: 5,
  [CefrLevel.C2]: 6,
};

const ALL_LEVELS = Object.values(CefrLevel);

export function computeOnboardingReviewsPerDay(newPerDay: number): number {
  return Math.min(1000, Math.max(100, newPerDay * 10));
}

export function getLevelsBelow(level: CefrLevel): CefrLevel[] {
  const rank = CEFR_ORDER[level];
  return ALL_LEVELS.filter((candidate) => CEFR_ORDER[candidate] < rank);
}

export function getMatchingSuggestionLevels(level: CefrLevel): CefrLevel[] {
  const rank = CEFR_ORDER[level];
  return ALL_LEVELS.filter(
    (candidate) =>
      CEFR_ORDER[candidate] === rank || CEFR_ORDER[candidate] === rank + 1,
  );
}
