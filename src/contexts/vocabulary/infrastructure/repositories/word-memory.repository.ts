import { Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import { MEMORY_SCHEDULER_CONFIG } from '../../domain/memory/memory-scheduler.config';
import type { Review } from '../../domain/memory/review';
import { WordMemory } from '../../domain/memory/word-memory';
import type {
  IWordMemoryRepository,
  WordMemories,
} from '../../domain/repositories/word-memory.repository.interface';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { MemoryStateEntity } from '../entities/memory-state.entity';
import { ReviewLogEntity } from '../entities/review-log.entity';
import { WordEntity } from '../entities/word.entity';
import { toChunks } from '../chunks';
import { visibleFolderCondition } from './folder-visibility';

@Injectable()
export class WordMemoryRepository implements IWordMemoryRepository {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(MemoryScheduler)
    private readonly scheduler: MemoryScheduler,
  ) {}

  async change<T>(
    userId: string,
    {
      wordIds = [],
      reviewIds = [],
    }: { wordIds?: string[]; reviewIds?: string[] },
    change: (memories: WordMemories) => T,
  ): Promise<T> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`vocab_word_memory:${userId}`],
      );
      const visibleIds = await this.lockVisibleWords(manager, userId, wordIds);
      const recorded = await manager.find(ReviewLogEntity, {
        select: { id: true, wordId: true },
        where: { userId, id: In(reviewIds) },
      });
      const words = await this.load(manager, userId, [
        ...new Set([...visibleIds, ...recorded.map(({ wordId }) => wordId)]),
      ]);

      const result = change({
        visible: new Map(
          visibleIds.map((wordId) => [wordId, pick(words, wordId)]),
        ),
        recorded: new Map(
          recorded.map(({ id, wordId }) => [id, pick(words, wordId)]),
        ),
      });
      await this.store(manager, userId, [...words.values()]);
      return result;
    });
  }

  // The lock keeps a word from being deleted before its reviews are stored.
  private async lockVisibleWords(
    manager: EntityManager,
    userId: string,
    wordIds: string[],
  ): Promise<string[]> {
    if (wordIds.length === 0) return [];
    const words = await manager
      .createQueryBuilder(WordEntity, 'word')
      .select('word.id')
      .where('word.id IN (:...wordIds)', { wordIds })
      .andWhere((query) => {
        const visible = query
          .subQuery()
          .select('1')
          .from(FlashcardEntity, 'flashcard')
          .innerJoin('flashcard.folder', 'folder')
          .where('flashcard.wordId = word.id')
          .andWhere(visibleFolderCondition('folder'))
          .getQuery();
        return `EXISTS ${visible}`;
      })
      .setParameter('userId', userId)
      .setLock('for_key_share')
      .getMany();
    return words.map(({ id }) => id);
  }

  private async load(
    manager: EntityManager,
    userId: string,
    wordIds: string[],
  ): Promise<Map<string, WordMemory>> {
    const states = await manager.findBy(MemoryStateEntity, {
      userId,
      wordId: In(wordIds),
    });
    const logs = await manager.findBy(ReviewLogEntity, {
      userId,
      wordId: In(wordIds),
    });
    const stateByWord = new Map(states.map((state) => [state.wordId, state]));
    const reviewsByWord = new Map<string, Review[]>(
      wordIds.map((wordId) => [wordId, []]),
    );
    for (const log of logs) reviewsByWord.get(log.wordId)?.push(toReview(log));

    return new Map(
      [...reviewsByWord].map(([wordId, reviews]) => {
        const entity = stateByWord.get(wordId);
        const snapshot = entity
          ? {
              state: toState(entity),
              resetAt: entity.resetAt,
              origin: entity.origin,
            }
          : null;
        return [
          wordId,
          new WordMemory(this.scheduler, userId, wordId, snapshot, reviews),
        ];
      }),
    );
  }

  private async store(
    manager: EntityManager,
    userId: string,
    words: WordMemory[],
  ): Promise<void> {
    const configId = MEMORY_SCHEDULER_CONFIG.id;
    const changed = words.filter(({ isChanged }) => isChanged);
    const states = changed.flatMap(({ wordId, snapshot }) =>
      snapshot
        ? [
            {
              ...snapshot.state,
              userId,
              wordId,
              resetAt: snapshot.resetAt,
              origin: snapshot.origin,
              configId,
            },
          ]
        : [],
    );
    const cleared = changed.flatMap(({ wordId, snapshot }) =>
      snapshot ? [] : [wordId],
    );
    const logs = words.flatMap(({ wordId, changedReviews }) =>
      changedReviews.map((review) => ({
        ...review,
        userId,
        wordId,
        kind: review.evidence.kind,
        configId,
      })),
    );

    if (states.length > 0) {
      await manager.upsert(MemoryStateEntity, states, ['userId', 'wordId']);
    }
    if (cleared.length > 0) {
      await manager.delete(MemoryStateEntity, { userId, wordId: In(cleared) });
    }
    for (const rows of toChunks(logs)) {
      await manager.upsert(ReviewLogEntity, rows, ['userId', 'id']);
    }
  }
}

function pick(words: Map<string, WordMemory>, wordId: string): WordMemory {
  const word = words.get(wordId);
  if (!word) throw new Error(`The memory of word ${wordId} was not loaded.`);
  return word;
}

function toState(entity: MemoryStateEntity) {
  const {
    stage,
    stability,
    stabilityFast,
    difficulty,
    intervalDays,
    dueAt,
    lastReviewedAt,
    learningStep,
    reps,
    lapses,
    level,
  } = entity;
  return {
    stage,
    stability,
    stabilityFast,
    difficulty,
    intervalDays,
    dueAt,
    lastReviewedAt,
    learningStep,
    reps,
    lapses,
    level,
  };
}

function toReview(log: ReviewLogEntity): Review {
  return {
    id: log.id,
    evidence: log.evidence,
    rating: log.rating,
    reviewedAt: log.reviewedAt,
    receivedAt: log.receivedAt,
    localDate: log.localDate,
    timeZone: log.timeZone,
    stateBefore: log.stateBefore,
    stateAfter: log.stateAfter,
    status: log.status,
  };
}
