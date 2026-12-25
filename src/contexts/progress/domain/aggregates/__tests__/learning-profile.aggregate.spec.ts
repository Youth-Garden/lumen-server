import { addDays } from '../../../../../shared/utils';
import { LearningProfile } from '../learning-profile.aggregate';

const TODAY = '2026-09-10';
const YESTERDAY = '2026-09-09';
const TWO_DAYS_AGO = '2026-09-08';

describe('LearningProfile', () => {
  const restore = (
    streak: number,
    lastActiveDay: string | null,
    freezes = 0,
    frozenDates: string[] = [],
  ) =>
    LearningProfile.reconstitute(
      'user-1',
      streak,
      lastActiveDay,
      0,
      0,
      15,
      freezes,
      frozenDates,
    );
  const daysEndingOn = (lastDay: string, count: number) =>
    Array.from({ length: count }, (_, index) => addDays(lastDay, -index));
  const state = (profile: LearningProfile) => ({
    streak: profile.currentStreak,
    freezes: profile.streakFreezes,
    last: profile.lastActivityDay,
    frozen: profile.frozenDates,
  });

  it('should start empty with a goal of 15 minutes', () => {
    const profile = LearningProfile.create('user-1');

    expect(state(profile)).toEqual({
      streak: 0,
      freezes: 0,
      last: null,
      frozen: [],
    });
    expect(profile.dailyGoalMinutes).toBe(15);
    expect(profile.unlockedBadges).toEqual([]);
  });

  describe('activity in order', () => {
    it('should start a streak and unlock the first badge', () => {
      const profile = LearningProfile.create('user-1');

      profile.recordActivity(50, TODAY);

      expect(profile.points).toBe(50);
      expect(state(profile)).toMatchObject({ streak: 1, last: TODAY });
      expect(profile.unlockedBadges).toContain('FIRST_BLOOD');
    });

    it('should add one per day, however often the learner studies', () => {
      const profile = LearningProfile.create('user-1');

      for (const day of [TWO_DAYS_AGO, YESTERDAY, YESTERDAY, TODAY, TODAY]) {
        profile.recordActivity(10, day);
      }

      expect(profile.points).toBe(50);
      expect(profile.currentStreak).toBe(3);
      expect(profile.unlockedBadges).toContain('STREAK_3_DAYS');
    });

    it('should use a freeze for a missed day', () => {
      const profile = restore(5, TWO_DAYS_AGO, 2);

      profile.recordActivity(20, TODAY);

      expect(state(profile)).toEqual({
        streak: 6,
        freezes: 2,
        last: TODAY,
        frozen: [YESTERDAY],
      });
    });

    it('should start again when the freezes do not cover the missed days', () => {
      const profile = restore(10, addDays(TODAY, -4));

      profile.recordActivity(20, TODAY);

      expect(profile.currentStreak).toBe(1);
    });

    it('should keep a freeze bought after the streak was lost', () => {
      const profile = restore(0, addDays(TODAY, -4), 3);

      profile.recordActivity(20, TODAY);

      expect(state(profile)).toEqual({
        streak: 1,
        freezes: 3,
        last: TODAY,
        frozen: [],
      });
    });
  });

  describe('late activity', () => {
    it('should restore the streak lost by the missed day (AC-539)', () => {
      const history = daysEndingOn(TWO_DAYS_AGO, 10);
      const profile = restore(10, TWO_DAYS_AGO);
      profile.recordActivity(1, TODAY, history);
      expect(profile.currentStreak).toBe(1);

      profile.recordActivity(1, YESTERDAY, [...history, TODAY]);
      const restored = state(profile);
      profile.recordActivity(1, TODAY, [...history, YESTERDAY, TODAY]);

      expect(restored).toMatchObject({ streak: 12, last: TODAY });
      expect(state(profile)).toEqual(restored);
      expect(profile.points).toBe(3);
    });

    it.each([
      [1, 2],
      [5, 5],
    ])(
      'should return the freeze of the day, from %i to %i (AC-540)',
      (before, after) => {
        const history = daysEndingOn(addDays(TODAY, -2), 9);
        const profile = restore(10, TODAY, before, [YESTERDAY]);

        profile.recordActivity(1, YESTERDAY, [...history, TODAY]);
        const returned = state(profile);
        profile.recordActivity(1, YESTERDAY, [...history, YESTERDAY, TODAY]);

        expect(returned).toEqual({
          streak: 11,
          freezes: after,
          last: TODAY,
          frozen: [],
        });
        expect(state(profile)).toEqual(returned);
      },
    );

    it('should return the freeze when the learner has not studied today', () => {
      const history = daysEndingOn(TWO_DAYS_AGO, 10);
      const profile = restore(10, TWO_DAYS_AGO, 1);
      profile.syncStreak(TODAY, false);
      expect(state(profile)).toMatchObject({ freezes: 0, last: YESTERDAY });

      profile.recordActivity(1, YESTERDAY, history);

      expect(state(profile)).toEqual({
        streak: 11,
        freezes: 1,
        last: YESTERDAY,
        frozen: [],
      });
    });

    it('should change nothing on a day that is already active (AC-541)', () => {
      const history = daysEndingOn(TODAY, 10);
      const profile = restore(10, TODAY, 3);
      const before = state(profile);

      profile.recordActivity(1, YESTERDAY, history);

      expect(state(profile)).toEqual(before);
    });

    it('should rebuild a lost streak from two late days in any order', () => {
      const history = daysEndingOn(addDays(TODAY, -3), 4);
      for (const days of [
        [TWO_DAYS_AGO, YESTERDAY],
        [YESTERDAY, TWO_DAYS_AGO],
      ]) {
        const profile = restore(4, addDays(TODAY, -3));
        profile.syncStreak(TODAY, false);
        expect(profile.currentStreak).toBe(0);

        profile.recordActivity(1, days[0], history);
        profile.recordActivity(1, days[1], [...history, days[0]]);

        expect(state(profile)).toMatchObject({ streak: 6, last: YESTERDAY });
      }
    });

    it('should not join a streak that ended earlier', () => {
      const profile = restore(1, TODAY, 1);

      profile.recordActivity(1, addDays(TODAY, -3), [
        addDays(TODAY, -4),
        TODAY,
      ]);

      expect(state(profile)).toMatchObject({ streak: 1, last: TODAY });
    });

    it('should keep the days of an old streak that have no activity', () => {
      const profile = restore(30, TODAY, 0, [YESTERDAY]);

      profile.recordActivity(1, YESTERDAY, [TWO_DAYS_AGO, TODAY]);

      expect(profile.currentStreak).toBe(31);
    });
  });

  describe('syncStreak and streakOn', () => {
    it('should use the last freeze, then lose the streak', () => {
      const profile = restore(2, addDays(TODAY, -3), 1);
      expect(profile.streakOn(TODAY)).toBe(0);

      expect(profile.syncStreak(TODAY, false)).toBe(true);

      expect(state(profile)).toEqual({
        streak: 0,
        freezes: 0,
        last: TWO_DAYS_AGO,
        frozen: [TWO_DAYS_AGO],
      });
    });

    it('should show the streak while it can still be saved', () => {
      expect(restore(5, YESTERDAY).streakOn(TODAY)).toBe(5);
      expect(restore(5, TWO_DAYS_AGO).streakOn(TODAY)).toBe(0);
      expect(restore(5, TWO_DAYS_AGO, 1).streakOn(TODAY)).toBe(5);
    });

    it('should not change when the learner moves to an earlier time zone', () => {
      const profile = restore(5, TODAY);

      expect(profile.syncStreak(YESTERDAY, true)).toBe(false);

      expect(profile.streakOn(YESTERDAY)).toBe(5);
    });
  });

  describe('longestStreak', () => {
    it('should count studied days across frozen days, without the frozen ones', () => {
      const profile = restore(1, TODAY, 0, [TWO_DAYS_AGO]);
      const days = [
        TODAY,
        YESTERDAY,
        addDays(TODAY, -3),
        ...daysEndingOn('2026-08-01', 2),
      ];

      expect(profile.longestStreak(days)).toBe(3);
    });

    it('should not be shorter than the saved streak of an old account', () => {
      expect(restore(30, TODAY).longestStreak([TODAY])).toBe(30);
      expect(LearningProfile.create('user-1').longestStreak([])).toBe(0);
    });
  });

  it('should unlock XP badges at their thresholds', () => {
    const profile = LearningProfile.create('user-1');

    profile.recordActivity(1200, YESTERDAY);
    expect(profile.unlockedBadges).toContain('XP_1000');
    expect(profile.unlockedBadges).not.toContain('XP_5000');

    profile.recordActivity(4000, TODAY);
    expect(profile.unlockedBadges).toContain('XP_5000');
  });
});
