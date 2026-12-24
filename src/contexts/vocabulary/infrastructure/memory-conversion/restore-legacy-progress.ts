import { DataSource, EntityManager, In } from 'typeorm';
import { toLegacyProgress } from '../../domain/memory/legacy-progress';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { MemoryOrigin } from '../../domain/memory/word-memory';
import { MemoryStateEntity } from '../entities/memory-state.entity';
import { UserProgressEntity } from '../entities/user-progress.entity';

export interface RestoreCounts {
  words: number;
  rows: number;
  wordsWithoutOldRow: number;
}

export async function restoreLegacyProgress(
  dataSource: DataSource,
  isDryRun: boolean,
): Promise<RestoreCounts> {
  const counts: RestoreCounts = { words: 0, rows: 0, wordsWithoutOldRow: 0 };
  const learners = await changedStates(dataSource.manager)
    .select('DISTINCT state.userId', 'userId')
    .orderBy('state.userId')
    .getRawMany<{ userId: string }>();

  for (const { userId } of learners) {
    await dataSource.transaction(async (manager) => {
      const states = await changedStates(manager)
        .andWhere('state.userId = :userId', { userId })
        .getMany();
      for (const state of states) {
        const rows = await findOldRows(manager, state);
        counts.words++;
        counts.rows += rows.length;
        if (rows.length === 0) counts.wordsWithoutOldRow++;
        if (isDryRun || rows.length === 0) continue;
        await manager.update(
          UserProgressEntity,
          { id: In(rows.map(({ id }) => id)) },
          toLegacyProgress(state),
        );
      }
    });
  }
  return counts;
}

function changedStates(manager: EntityManager) {
  return manager
    .createQueryBuilder(MemoryStateEntity, 'state')
    .where('(state.origin = :origin OR state.resetAt IS NOT NULL)', {
      origin: MemoryOrigin.REVIEW,
    });
}

function findOldRows(
  manager: EntityManager,
  { userId, wordId }: MemoryStateEntity,
): Promise<UserProgressEntity[]> {
  return manager
    .createQueryBuilder(UserProgressEntity, 'progress')
    .innerJoin(FlashcardEntity, 'card', 'card.id = progress.flashcardId')
    .where('progress.userId = :userId', { userId })
    .andWhere('card.wordId = :wordId', { wordId })
    .getMany();
}
