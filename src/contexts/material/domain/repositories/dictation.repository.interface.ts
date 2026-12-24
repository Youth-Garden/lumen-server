import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { DictationSentence } from '../dictation-scoring';

export interface DictationLesson {
  id: string;
  title: I18nString;
  sentences: DictationSentence[];
}

export interface DictationAttempt {
  userId: string;
  materialId: string;
  score: number;
  /** The learner's day (YYYY-MM-DD). */
  day: string;
}

export interface SavedAttempt {
  /** False when this lesson was already rewarded that day. */
  isRewarded: boolean;
  bestScore: number;
}

export interface IDictationRepository {
  findLesson(materialId: string): Promise<DictationLesson | null>;
  saveAttempt(attempt: DictationAttempt): Promise<SavedAttempt>;
}

export const DICTATION_REPOSITORY = Symbol('DICTATION_REPOSITORY');
