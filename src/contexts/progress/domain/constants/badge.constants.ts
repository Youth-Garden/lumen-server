export enum BadgeMetric {
  XP = 'XP',
  STREAK = 'STREAK',
}

export interface BadgeRule {
  readonly code: string;
  readonly metric: BadgeMetric;
  readonly target: number;
}

export const BADGE_RULES: readonly BadgeRule[] = [
  { code: 'FIRST_BLOOD', metric: BadgeMetric.XP, target: 1 },
  { code: 'STREAK_3_DAYS', metric: BadgeMetric.STREAK, target: 3 },
  { code: 'STREAK_7_DAYS', metric: BadgeMetric.STREAK, target: 7 },
  { code: 'STREAK_30_DAYS', metric: BadgeMetric.STREAK, target: 30 },
  { code: 'XP_1000', metric: BadgeMetric.XP, target: 1000 },
  { code: 'XP_5000', metric: BadgeMetric.XP, target: 5000 },
];
