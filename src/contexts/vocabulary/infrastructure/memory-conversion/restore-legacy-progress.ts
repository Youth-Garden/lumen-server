import { DataSource, EntityManager } from 'typeorm';
import { toLegacyProgress } from '../../domain/memory/legacy-progress';
import { MemoryOrigin } from '../../domain/memory/word-memory';
import { toChunks } from '../chunks';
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
      const rowsByWord = await findOldRows(manager, userId);
      const restored = states.flatMap((state) => {
        const rows = rowsByWord.get(state.wordId) ?? [];
        if (rows.length === 0) counts.wordsWithoutOldRow++;
        return rows.map(({ id, flashcardId }) => ({
          id,
          userId,
          flashcardId,
          ...toLegacyProgress(state),
        }));
      });
      counts.words += states.length;
      counts.rows += restored.length;
      if (isDryRun) return;
      for (const rows of toChunks(restored)) {
        await manager.upsert(UserProgressEntity, rows, ['id']);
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

async function findOldRows(
  manager: EntityManager,
  userId: string,
): Promise<Map<string, UserProgressEntity[]>> {
  const rows = await manager.find(UserProgressEntity, {
    where: { userId },
    relations: { flashcard: true },
  });
  const rowsByWord = new Map<string, UserProgressEntity[]>();
  for (const row of rows) {
    const { wordId } = row.flashcard;
    rowsByWord.set(wordId, [...(rowsByWord.get(wordId) ?? []), row]);
  }
  return rowsByWord;
}
