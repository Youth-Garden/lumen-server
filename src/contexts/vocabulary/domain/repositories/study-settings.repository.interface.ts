import type { StudySettings } from '../memory/study-settings';

export const STUDY_SETTINGS_REPOSITORY = Symbol('STUDY_SETTINGS_REPOSITORY');

export interface IStudySettingsRepository {
  /** Null when the learner never changed the defaults. */
  findByUserId(userId: string): Promise<StudySettings | null>;
  save(userId: string, settings: StudySettings): Promise<void>;
}
