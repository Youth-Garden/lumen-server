import type { WordMemory } from '../memory/word-memory';

export const WORD_MEMORY_REPOSITORY = Symbol('WORD_MEMORY_REPOSITORY');

export interface WordMemories {
  /** Memories of the requested words that the learner can see. */
  visible: Map<string, WordMemory>;
  /** Memories of the words that already have one of the requested reviews. */
  recorded: Map<string, WordMemory>;
}

export interface IWordMemoryRepository {
  /**
   * Runs `change` while no other request can change the memories of the
   * learner, then stores everything it changed or nothing at all.
   */
  change<T>(
    userId: string,
    target: { wordIds?: string[]; reviewIds?: string[] },
    change: (memories: WordMemories) => T,
  ): Promise<T>;
}
