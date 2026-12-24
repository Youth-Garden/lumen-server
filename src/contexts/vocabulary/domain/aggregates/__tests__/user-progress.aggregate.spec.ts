import { UserProgress } from '../user-progress.aggregate';
import { SRS_CONFIG } from '../../constants/user-progress.constants';

describe('UserProgress Aggregate', () => {
  const mockUserId = 'user-123';
  const mockFlashcardId = 'card-456';

  describe('create', () => {
    it('should create initial user progress with level 0 and 0 score', () => {
      const progress = UserProgress.create(mockUserId, mockFlashcardId);

      expect(progress.id).toBeDefined();
      expect(progress.userId).toBe(mockUserId);
      expect(progress.flashcardId).toBe(mockFlashcardId);
      expect(progress.level).toBe(0);
      expect(progress.learningStep).toBe(0);
      expect(progress.masteryScore).toBe(0);
      expect(progress.nextReviewAt).toBeNull();
    });
  });

  describe('reviewCorrect with Fast Track', () => {
    it('should jump to level 5 and score 100 when FAST_TRACK_KNOWN is applied', () => {
      const progress = UserProgress.create(mockUserId, mockFlashcardId);

      progress.reviewCorrect(true, false);

      expect(progress.level).toBe(SRS_CONFIG.FAST_TRACK.KNOWN.level);
      expect(progress.masteryScore).toBe(
        SRS_CONFIG.FAST_TRACK.KNOWN.masteryScore,
      );
      expect(progress.intervalDays).toBe(
        SRS_CONFIG.FAST_TRACK.KNOWN.intervalDays,
      );
      expect(progress.nextReviewAt).not.toBeNull();
    });

    it('should jump to level 2 when FAST_TRACK_TEMP is applied', () => {
      const progress = UserProgress.create(mockUserId, mockFlashcardId);

      progress.reviewCorrect(false, true);

      expect(progress.level).toBe(SRS_CONFIG.FAST_TRACK.TEMP_MEMORY.level);
      expect(progress.masteryScore).toBe(
        SRS_CONFIG.FAST_TRACK.TEMP_MEMORY.masteryScore,
      );
      expect(progress.intervalDays).toBe(
        SRS_CONFIG.FAST_TRACK.TEMP_MEMORY.intervalDays,
      );
    });
  });

  describe('reviewCorrect step progression from Level 0', () => {
    it('should increment learning steps on standard correct review', () => {
      const progress = UserProgress.create(mockUserId, mockFlashcardId);

      progress.reviewCorrect();
      expect(progress.learningStep).toBe(1);
      expect(progress.level).toBe(0);

      // Advance through all steps to graduate
      for (let i = 2; i <= SRS_CONFIG.LEARNING_STEPS_TO_GRADUATE; i++) {
        progress.reviewCorrect();
      }

      expect(progress.level).toBe(1);
      expect(progress.masteryScore).toBe(SRS_CONFIG.LEVEL_0_MAX_MASTERY_SCORE);
    });
  });

  describe('reviewWrong penalty', () => {
    it('should penalize mastery score and reset current level review count', () => {
      const progress = UserProgress.restore(
        'prog-1',
        mockUserId,
        mockFlashcardId,
        60,
        3,
        0,
        2,
        3,
        new Date(),
        new Date(),
      );

      progress.reviewWrong();

      expect(progress.masteryScore).toBe(
        60 - SRS_CONFIG.WRONG_ANSWER_SCORE_PENALTY,
      );
      expect(progress.reviewCountAtCurrentLevel).toBe(0);
      expect(progress.nextReviewAt).not.toBeNull();
    });
  });

  describe('resetToUnlearned', () => {
    it('should reset all progress fields back to 0', () => {
      const progress = UserProgress.restore(
        'prog-1',
        mockUserId,
        mockFlashcardId,
        80,
        4,
        0,
        2,
        7,
        new Date(),
        new Date(),
      );

      progress.resetToUnlearned();

      expect(progress.level).toBe(0);
      expect(progress.learningStep).toBe(0);
      expect(progress.masteryScore).toBe(0);
      expect(progress.intervalDays).toBe(0);
      expect(progress.nextReviewAt).toBeNull();
    });
  });

  describe('spaced repetition schedule', () => {
    const HOUR = 60 * 60 * 1000;
    const DAY = 24 * HOUR;
    const now = new Date('2026-09-10T03:00:00Z');

    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(now);
    });

    afterEach(() => jest.useRealTimers());

    const atLevel = (
      level: number,
      dueInMs: number,
      reviewCount = 0,
      intervalDays = 30,
    ) =>
      UserProgress.restore(
        'prog-1',
        mockUserId,
        mockFlashcardId,
        level * 20,
        level,
        6,
        reviewCount,
        intervalDays,
        new Date(now.getTime() - DAY),
        new Date(now.getTime() + dueInMs),
      );

    const waitMs = (progress: UserProgress) =>
      Number(progress.nextReviewAt) - now.getTime();

    it.each([1, 2, 3, 4, 5])(
      'should not change level %i when a correct answer comes early',
      (level) => {
        const progress = atLevel(level, HOUR, 1);

        progress.reviewCorrect();

        expect(progress.level).toBe(level);
        expect(progress.masteryScore).toBe(level * 20);
        expect(progress.reviewCountAtCurrentLevel).toBe(1);
        expect(waitMs(progress)).toBe(HOUR);
      },
    );

    it.each([
      [1, 4 * HOUR],
      [2, DAY],
    ])(
      'should repeat the interval of level %i until it has enough reviews',
      (level, interval) => {
        const progress = atLevel(level, 0);

        progress.reviewCorrect();

        expect(progress.level).toBe(level);
        expect(progress.reviewCountAtCurrentLevel).toBe(1);
        expect(waitMs(progress)).toBe(interval);
      },
    );

    it.each([
      [1, 1, 1],
      [2, 1, 3],
      [3, 0, 7],
      [4, 0, 30],
    ])(
      'should promote level %i after enough due reviews',
      (level, reviewCount, days) => {
        const progress = atLevel(level, -HOUR, reviewCount);

        progress.reviewCorrect();

        expect(progress.level).toBe(level + 1);
        expect(progress.masteryScore).toBe((level + 1) * 20);
        expect(progress.reviewCountAtCurrentLevel).toBe(0);
        expect(waitMs(progress)).toBe(days * DAY);
      },
    );

    it.each([
      [30, 60],
      [120, 180],
    ])('should extend level 5 from %i to %i days', (current, next) => {
      const progress = atLevel(5, 0, 0, current);

      progress.reviewCorrect();

      expect(waitMs(progress)).toBe(next * DAY);
    });

    it.each([HOUR, -HOUR])(
      'should lower the level and wait four hours after a wrong answer (due in %i ms)',
      (dueInMs) => {
        const progress = atLevel(3, dueInMs, 1);

        progress.reviewWrong();

        expect([progress.level, progress.masteryScore]).toEqual([2, 40]);
        expect(progress.reviewCountAtCurrentLevel).toBe(0);
        expect(waitMs(progress)).toBe(4 * HOUR);
      },
    );

    it.each([
      [true, 5, 30],
      [false, 2, 1],
    ])(
      'should clear the review count on a fast track (known: %s)',
      (isKnown, level, days) => {
        const progress = atLevel(1, HOUR, 1);

        progress.reviewCorrect(isKnown, !isKnown);

        expect(progress.level).toBe(level);
        expect(progress.reviewCountAtCurrentLevel).toBe(0);
        expect(waitMs(progress)).toBe(days * DAY);
      },
    );

    it('should stop a new word from being due once it is answered correctly', () => {
      const progress = UserProgress.create(mockUserId, mockFlashcardId);
      progress.reviewCorrect();
      progress.reviewWrong();
      expect(waitMs(progress)).toBe(4 * HOUR);

      jest.setSystemTime(now.getTime() + 5 * HOUR);
      progress.reviewCorrect();

      expect(progress.learningStep).toBe(2);
      expect(progress.nextReviewAt).toBeNull();
    });
  });
});
