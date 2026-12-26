import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { CefrLevel } from '../../domain/types/cefr-level';

export const STUDY_PREFERENCES_REPOSITORY = Symbol(
  'STUDY_PREFERENCES_REPOSITORY',
);

export interface StudyPreferencesRecord {
  level: CefrLevel | null;
  currentFolderId: string | null;
  isOnboarded: boolean;
}

export interface StudySuggestionItem {
  folderId: string;
  name: I18nString;
  description: I18nString | null;
  imageUrl: string | null;
  wordCount: number;
  wordsAtLevel: number;
}

export interface CompleteOnboardingInput {
  userId: string;
  level: CefrLevel | null;
  folderId: string | null;
  newPerDay: number;
  reviewsPerDay: number;
  dailyGoalMinutes: number;
}

export interface IStudyPreferencesRepository {
  findByUserId(userId: string): Promise<StudyPreferencesRecord>;
  savePreferences(
    userId: string,
    level: CefrLevel | null,
    currentFolderId: string | null,
  ): Promise<{ level: CefrLevel | null; currentFolderId: string | null }>;
  findSuggestions(level?: CefrLevel): Promise<StudySuggestionItem[]>;
  completeOnboarding(input: CompleteOnboardingInput): Promise<void>;
}
