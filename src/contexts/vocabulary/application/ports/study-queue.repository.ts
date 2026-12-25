import type { StartedWord, StudyCounts } from '../../domain/memory/study-queue';
import type { StudyCardDto } from '../responses/study-queue.response.dto';

export const STUDY_QUEUE_REPOSITORY = Symbol('STUDY_QUEUE_REPOSITORY');

export interface StudyScope {
  userId: string;
  folderId?: string;
  topic?: string;
}

export interface IStudyQueueRepository {
  /** Started words in every folder the learner can see. */
  findStartedWords(scope: StudyScope): Promise<StartedWord[]>;
  findNewWordIds(scope: StudyScope): Promise<string[]>;
  countStudied(userId: string, localDate: string): Promise<StudyCounts>;
  /** One card per word, from the scope. */
  findCards(scope: StudyScope, wordIds: string[]): Promise<StudyCardDto[]>;
}
