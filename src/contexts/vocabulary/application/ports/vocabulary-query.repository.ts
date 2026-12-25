import type { MemoryState, StudyTime } from '../../domain/memory/memory-state';
import type { FolderTopicResponseDto } from '../responses/folder-topic.response.dto';
import type {
  FlashcardSummaryDto,
  FolderDetailResponseDto,
  FolderResponseDto,
} from '../responses/folder.response.dto';

export const VOCABULARY_QUERY_REPOSITORY = Symbol(
  'VOCABULARY_QUERY_REPOSITORY',
);

export type FolderWord = Omit<FlashcardSummaryDto, 'memory'>;

export interface LevelCount {
  level: number;
  words: number;
  dueWords: number;
}

export interface MissedWord {
  wordId: string;
  errors: number;
  reviews: number;
}

export interface IVocabularyQueryRepository {
  findFoldersByUserId(
    userId: string,
    time: StudyTime,
  ): Promise<FolderResponseDto[]>;
  findFolderByIdAndUserId(
    id: string,
    userId: string,
    time: StudyTime,
  ): Promise<FolderDetailResponseDto | null>;
  findFolderTopics(
    folderId: string,
    userId: string,
    time: StudyTime,
  ): Promise<FolderTopicResponseDto[]>;
  findAllTopics(
    userId: string,
    search: string | undefined,
    page: number,
    limit: number,
  ): Promise<FolderTopicResponseDto[]>;
  findFolderWords(
    folderId: string,
    topic: string | undefined,
    page: number,
    limit: number,
  ): Promise<{ words: FolderWord[]; total: number }>;
  /** Words that were never studied are left out. */
  findMemoryStates(
    userId: string,
    wordIds: string[],
  ): Promise<Map<string, MemoryState>>;
  /** Counts each visible word once, however many folders hold it. */
  countWordsByLevel(userId: string, time: StudyTime): Promise<LevelCount[]>;
  /** Highest share of wrong answers first, without words never missed. */
  findMissedWords(userId: string, limit: number): Promise<MissedWord[]>;
}
