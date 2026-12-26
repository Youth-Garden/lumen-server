import { DataSource, EntityManager } from 'typeorm';
import {
  isStarted,
  pickBestProgress,
  toMemoryState,
} from '../../domain/memory/legacy-progress';
import { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import { MEMORY_SCHEDULER_CONFIG } from '../../domain/memory/memory-scheduler.config';
import { toChunks } from '../chunks';
import { MemoryConversionEntity } from '../entities/memory-conversion.entity';
import { MemoryOrigin } from '../../domain/memory/word-memory';
import { MemoryStateEntity } from '../entities/memory-state.entity';
import { UserProgressEntity } from '../entities/user-progress.entity';

export interface ConversionCounts {
  learners: number;
  wordsByLevel: number[];
  mergedWords: number;
  alreadyConverted: number;
  notStarted: number;
}

export async function convertProgress(
  dataSource: DataSource,
  isDryRun: boolean,
): Promise<ConversionCounts> {
  const scheduler = await MemoryScheduler.create({ enableFuzz: false });
  const now = new Date();
  const counts: ConversionCounts = {
    learners: 0,
    wordsByLevel: [0, 0, 0, 0, 0, 0],
    mergedWords: 0,
    alreadyConverted: 0,
    notStarted: 0,
  };

  const learners = await dataSource
    .getRepository(UserProgressEntity)
    .createQueryBuilder('progress')
    .select('DISTINCT progress.userId', 'userId')
    .orderBy('progress.userId')
    .getRawMany<{ userId: string }>();
  for (const { userId } of learners) {
    const states = await dataSource.transaction(async (manager) => {
      const created = await buildStates(
        manager,
        scheduler,
        userId,
        now,
        counts,
      );
      if (!isDryRun) {
        for (const rows of toChunks(created)) {
          await manager.insert(MemoryStateEntity, rows);
        }
      }
      return created;
    });
    if (states.length > 0) counts.learners++;
    states.forEach(({ level }) => counts.wordsByLevel[level]++);
  }

  if (!isDryRun) await recordConversion(dataSource, now, counts);
  return counts;
}

async function buildStates(
  manager: EntityManager,
  scheduler: MemoryScheduler,
  userId: string,
  now: Date,
  counts: ConversionCounts,
) {
  const rows = await manager.find(UserProgressEntity, {
    where: { userId },
    relations: { flashcard: true },
  });
  const existing = await manager.find(MemoryStateEntity, {
    select: { wordId: true },
    where: { userId },
  });
  const converted = new Set(existing.map(({ wordId }) => wordId));
  const rowsByWord = new Map<string, UserProgressEntity[]>();
  for (const row of rows) {
    const { wordId } = row.flashcard;
    rowsByWord.set(wordId, [...(rowsByWord.get(wordId) ?? []), row]);
  }

  return [...rowsByWord].flatMap(([wordId, wordRows]) => {
    if (converted.has(wordId)) {
      counts.alreadyConverted++;
      return [];
    }
    const started = wordRows.filter(isStarted);
    if (started.length === 0) {
      counts.notStarted++;
      return [];
    }
    if (started.length > 1) counts.mergedWords++;
    return [
      {
        ...toMemoryState(scheduler, pickBestProgress(started), now),
        userId,
        wordId,
        origin: MemoryOrigin.LEGACY,
        configId: MEMORY_SCHEDULER_CONFIG.id,
      },
    ];
  });
}

async function recordConversion(
  dataSource: DataSource,
  convertedAt: Date,
  counts: ConversionCounts,
): Promise<void> {
  const conversions = dataSource.getRepository(MemoryConversionEntity);
  if (counts.learners === 0 && (await conversions.exists())) return;
  await conversions.insert({
    convertedAt,
    configId: MEMORY_SCHEDULER_CONFIG.id,
    counts: { ...counts },
  });
}
