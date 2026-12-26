import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomUUID } from 'crypto';
import {
  CompleteOnboardingDto,
  ListStudySuggestionsDto,
  UpdateStudyPreferencesDto,
} from '../../application/dtos/study-preferences.dto';
import {
  computeOnboardingReviewsPerDay,
  getLevelsBelow,
  getMatchingSuggestionLevels,
} from '../study-preferences';
import { CefrLevel } from '../types/cefr-level';

describe('study-preferences (EXP-01-BE)', () => {
  it('should compute onboarding reviewsPerDay as max(100, min(1000, newPerDay * 10)) (AC-545)', () => {
    expect(computeOnboardingReviewsPerDay(0)).toBe(100);
    expect(computeOnboardingReviewsPerDay(5)).toBe(100);
    expect(computeOnboardingReviewsPerDay(10)).toBe(100);
    expect(computeOnboardingReviewsPerDay(20)).toBe(200);
    expect(computeOnboardingReviewsPerDay(30)).toBe(300);
    expect(computeOnboardingReviewsPerDay(100)).toBe(1000);
  });

  it('should identify CEFR levels strictly below the learner level (AC-417)', () => {
    expect(getLevelsBelow(CefrLevel.A1)).toEqual([]);
    expect(getLevelsBelow(CefrLevel.B1)).toEqual([CefrLevel.A1, CefrLevel.A2]);
    expect(getLevelsBelow(CefrLevel.C2)).toEqual([
      CefrLevel.A1,
      CefrLevel.A2,
      CefrLevel.B1,
      CefrLevel.B2,
      CefrLevel.C1,
    ]);
  });

  it('should identify suggestion target levels at level or one level above (AC-416)', () => {
    expect(getMatchingSuggestionLevels(CefrLevel.B1)).toEqual([
      CefrLevel.B1,
      CefrLevel.B2,
    ]);
    expect(getMatchingSuggestionLevels(CefrLevel.C2)).toEqual([CefrLevel.C2]);
  });

  it('should validate onboarding, preferences, and suggestions DTOs', async () => {
    const validOnboarding = plainToInstance(CompleteOnboardingDto, {
      level: CefrLevel.B1,
      folderId: randomUUID(),
      newPerDay: 20,
      dailyGoalMinutes: 20,
    });
    expect(await validate(validOnboarding)).toHaveLength(0);

    const nullOnboarding = plainToInstance(CompleteOnboardingDto, {
      level: null,
      folderId: null,
      newPerDay: 5,
      dailyGoalMinutes: 5,
    });
    expect(await validate(nullOnboarding)).toHaveLength(0);

    const lowGoal = plainToInstance(CompleteOnboardingDto, {
      level: null,
      folderId: null,
      newPerDay: 5,
      dailyGoalMinutes: 4,
    });
    expect((await validate(lowGoal)).length).toBeGreaterThan(0);

    const highGoal = plainToInstance(CompleteOnboardingDto, {
      level: null,
      folderId: null,
      newPerDay: 5,
      dailyGoalMinutes: 181,
    });
    expect((await validate(highGoal)).length).toBeGreaterThan(0);

    const badPrefs = plainToInstance(UpdateStudyPreferencesDto, {
      level: CefrLevel.A1,
    });
    expect((await validate(badPrefs)).length).toBeGreaterThan(0);

    const badSuggestions = plainToInstance(ListStudySuggestionsDto, {
      level: 'Z9',
    });
    expect((await validate(badSuggestions)).length).toBeGreaterThan(0);
  });
});
