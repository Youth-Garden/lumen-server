export interface StudySettings {
  newPerDay: number;
  reviewsPerDay: number;
}

export const DEFAULT_STUDY_SETTINGS: Readonly<StudySettings> = {
  newPerDay: 10,
  reviewsPerDay: 100,
};

export const STUDY_SETTINGS_LIMITS = {
  newPerDay: { min: 0, max: 100 },
  reviewsPerDay: { min: 10, max: 1000 },
} as const;
