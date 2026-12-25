import { AppException } from '../../../../shared/domain/exceptions/app.exception';
import { addDays, daysBetween } from '../../../../shared/utils';
import {
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_COST,
} from '../constants/progress.constants';
import {
  BADGE_RULES,
  BadgeMetric,
  type BadgeRule,
} from '../constants/badge.constants';
import { ProgressEx } from '../exceptions/progress.exception';

export interface BadgeProgress extends BadgeRule {
  current: number;
  unlocked: boolean;
}

export class LearningProfile {
  private constructor(
    private readonly userId: string,
    private streak: number,
    private lastActiveDay: string | null,
    private totalPoints: number,
    private _totalXpEarned: number,
    private _dailyGoalMinutes: number,
    private _streakFreezes: number = 0,
    private _unlockedBadges: string[] = [],
    private _frozenDates: string[] = [],
  ) {}

  static create(userId: string): LearningProfile {
    return new LearningProfile(userId, 0, null, 0, 0, 15, 0, [], []);
  }

  static reconstitute(
    userId: string,
    streak: number,
    lastActiveDay: string | null,
    totalPoints: number,
    totalXpEarned: number,
    dailyGoalMinutes: number,
    streakFreezes: number,
    frozenDates: string[] = [],
  ): LearningProfile {
    return new LearningProfile(
      userId,
      streak,
      lastActiveDay,
      totalPoints,
      totalXpEarned,
      dailyGoalMinutes,
      streakFreezes,
      [],
      frozenDates,
    );
  }

  get id(): string {
    return this.userId;
  }

  /** The stored streak, which may already be lost. See `streakOn`. */
  get currentStreak(): number {
    return this.streak;
  }

  streakOn(today: string): number {
    if (this.streak === 0 || !this.lastActiveDay) return this.streak;
    const missedDays = daysBetween(this.lastActiveDay, today) - 1;
    return missedDays <= this._streakFreezes ? this.streak : 0;
  }

  /** Frozen days join two parts of a streak but do not count. */
  longestStreak(activeDays: Iterable<string>): number {
    const studied = new Set(activeDays);
    const days = [...new Set([...studied, ...this._frozenDates])].sort();
    let longest = this.streak;
    let current = 0;
    days.forEach((day, index) => {
      if (index > 0 && day !== addDays(days[index - 1], 1)) current = 0;
      if (studied.has(day)) current += 1;
      longest = Math.max(longest, current);
    });
    return longest;
  }

  /** Uses freezes for missed days, or ends the streak when they run out. */
  syncStreak(today: string, hasActivityToday: boolean): boolean {
    let changed = false;
    if (hasActivityToday && !this.lastActiveDay) {
      this.lastActiveDay = today;
      changed = true;
    }
    if (!this.lastActiveDay) return changed;

    const missedDays = daysBetween(this.lastActiveDay, today) - 1;
    if (missedDays < 0 && this.streak === 0 && hasActivityToday) {
      this.streak = 1;
      return true;
    }
    if (missedDays <= 0) return changed;

    if (!this.useFreezes(missedDays)) {
      this.streak = 0;
      this._streakFreezes = 0;
    }
    return true;
  }

  get lastActivityDay(): string | null {
    return this.lastActiveDay;
  }

  get points(): number {
    return this.totalPoints;
  }

  get totalXpEarned(): number {
    return this._totalXpEarned;
  }

  badgeProgressOn(today: string): BadgeProgress[] {
    return this.badgeProgressFor(this.streakOn(today));
  }

  get dailyGoalMinutes(): number {
    return this._dailyGoalMinutes;
  }

  get streakFreezes(): number {
    return this._streakFreezes;
  }

  get unlockedBadges(): string[] {
    return [...this._unlockedBadges];
  }

  get frozenDates(): string[] {
    return [...this._frozenDates];
  }

  public restoreBadges(badges: string[]) {
    this._unlockedBadges = [...badges];
  }

  public updateSettings(dailyGoalMinutes: number): void {
    if (dailyGoalMinutes > 0) {
      this._dailyGoalMinutes = dailyGoalMinutes;
    }
  }

  public buyStreakFreeze(): void {
    if (this._streakFreezes >= MAX_STREAK_FREEZES) {
      throw new AppException(ProgressEx.StreakFreezeLimitReached);
    }
    if (this.totalPoints < STREAK_FREEZE_COST) {
      throw new AppException(ProgressEx.InsufficientPoints);
    }
    this.totalPoints -= STREAK_FREEZE_COST;
    this._streakFreezes += 1;
  }

  /** Whether recording this day again cannot change the streak. */
  isLastActiveDay(day: string): boolean {
    return (
      this.streak > 0 &&
      this.lastActiveDay === day &&
      !this._frozenDates.includes(day)
    );
  }

  /**
   * Records activity on a day that may be in the past. `activeDays` holds the
   * other days with activity; it is not needed when `isLastActiveDay` is true.
   */
  recordActivity(
    points: number,
    day: string,
    activeDays: Iterable<string> = [],
  ): void {
    this.totalPoints += points;
    this._totalXpEarned += points;

    const studied = new Set(activeDays);
    if (!this.isLastActiveDay(day) && !studied.has(day)) {
      this.addActiveDay(day, studied);
    }
    this.checkAndUnlockBadges();
  }

  private addActiveDay(day: string, studied: Set<string>): void {
    const last = this.lastActiveDay;
    // Days of a streak that have no stored activity, as in old accounts.
    let unexplainedDays = last
      ? Math.max(0, this.streak - this.countStreakEndingOn(last, studied))
      : 0;

    if (this._frozenDates.includes(day)) {
      this._frozenDates = this._frozenDates.filter((frozen) => frozen !== day);
      this.addFreeze();
    } else if (!last || (this.streak === 0 && day > addDays(last, 1))) {
      this._streakFreezes = Math.max(this._streakFreezes, 1);
    } else if (day > last) {
      if (this.useFreezes(daysBetween(last, day) - 1)) {
        this.addFreeze();
      } else {
        unexplainedDays = 0;
        this._streakFreezes = 1;
      }
    }

    studied.add(day);
    if (!this.lastActiveDay || day > this.lastActiveDay) {
      this.lastActiveDay = day;
    }
    this.streak =
      this.countStreakEndingOn(this.lastActiveDay, studied) + unexplainedDays;
  }

  private countStreakEndingOn(lastDay: string, studied: Set<string>): number {
    const frozen = new Set(this._frozenDates);
    let count = 0;
    for (
      let day = lastDay;
      studied.has(day) || frozen.has(day);
      day = addDays(day, -1)
    ) {
      if (studied.has(day)) count += 1;
    }
    return count;
  }

  /** Freezes the days after the last active one; false when some are left. */
  private useFreezes(missedDays: number): boolean {
    const used = Math.min(this._streakFreezes, missedDays);
    for (let count = 0; this.lastActiveDay && count < used; count++) {
      this.lastActiveDay = addDays(this.lastActiveDay, 1);
      this._frozenDates.push(this.lastActiveDay);
    }
    this._streakFreezes -= used;
    return used === missedDays;
  }

  private addFreeze(): void {
    this._streakFreezes = Math.min(MAX_STREAK_FREEZES, this._streakFreezes + 1);
  }

  private badgeProgressFor(streak: number): BadgeProgress[] {
    return BADGE_RULES.map((rule) => {
      const value =
        rule.metric === BadgeMetric.XP ? this._totalXpEarned : streak;
      const unlocked =
        this._unlockedBadges.includes(rule.code) || value >= rule.target;
      return { ...rule, unlocked, current: unlocked ? rule.target : value };
    });
  }

  private checkAndUnlockBadges(): void {
    this._unlockedBadges = [
      ...new Set([
        ...this._unlockedBadges,
        ...this.badgeProgressFor(this.streak)
          .filter((badge) => badge.unlocked)
          .map((badge) => badge.code),
      ]),
    ];
  }
}
