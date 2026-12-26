import { Flashcard } from '../aggregates/flashcard.aggregate';

export const FLASHCARD_REPOSITORY = Symbol('FLASHCARD_REPOSITORY');

export interface IFlashcardRepository {
  save(flashcard: Flashcard): Promise<void>;
  findById(id: string): Promise<Flashcard | null>;
  findVisibleByIds(
    ids: string[],
    userId: string,
  ): Promise<Map<string, Flashcard>>;
  findByFolderAndWord(
    folderId: string,
    wordId: string,
  ): Promise<Flashcard | null>;
  delete(id: string): Promise<void>;
}
