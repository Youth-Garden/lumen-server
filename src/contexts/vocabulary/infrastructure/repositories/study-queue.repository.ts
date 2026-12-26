import { Injectable } from '@nestjs/common';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import type {
  IStudyQueueRepository,
  StudyScope,
} from '../../application/ports/study-queue.repository';
import type { StudyCardDto } from '../../application/responses/study-queue.response.dto';
import {
  sortByOrderIndex,
  toWordDefinition,
} from '../../application/responses/word-definition.response.dto';
import {
  MemoryStage,
  type MemoryState,
} from '../../domain/memory/memory-state';
import { ReviewStatus } from '../../domain/memory/review';
import type { StartedWord, StudyCounts } from '../../domain/memory/study-queue';
import { getLevelsBelow } from '../../domain/study-preferences';
import type { CefrLevel } from '../../domain/types/cefr-level';
import { isCefrLevelEstimated } from '../../domain/types/word-source.type';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { MemoryStateEntity } from '../entities/memory-state.entity';
import { ReviewLogEntity } from '../entities/review-log.entity';
import {
  selectVisibleWordIds,
  visibleFolderCondition,
} from './folder-visibility';
import { filterByTopic } from './topic-filter';

const MEMORY_STATE_COLUMNS = [
  'stage',
  'stability',
  'stabilityFast',
  'difficulty',
  'intervalDays',
  'dueAt',
  'lastReviewedAt',
  'learningStep',
  'reps',
  'lapses',
  'level',
] as const satisfies readonly (keyof MemoryState)[];

@Injectable()
export class StudyQueueRepository implements IStudyQueueRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findStartedWords(scope: StudyScope): Promise<StartedWord[]> {
    const { userId, folderId } = scope;
    const query = this.dataSource
      .createQueryBuilder(MemoryStateEntity, 'state')
      .select('state.wordId', 'wordId')
      .where('state.userId = :userId', { userId })
      .andWhere('state.stage <> :newStage', { newStage: MemoryStage.NEW })
      .andWhere((words) => `state.wordId IN ${selectVisibleWordIds(words)}`);
    for (const column of MEMORY_STATE_COLUMNS) {
      query.addSelect(`state.${column}`, column);
    }
    const rows = await query.getRawMany<MemoryState & { wordId: string }>();
    const inScope = folderId
      ? new Set(
          (
            await this.selectCards(scope)
              .select('flashcard.wordId', 'wordId')
              .getRawMany<{ wordId: string }>()
          ).map(({ wordId }) => wordId),
        )
      : null;

    return rows.map(({ wordId, ...state }) => ({
      wordId,
      state,
      isInScope: inScope?.has(wordId) ?? true,
    }));
  }

  async findNewWordIds(
    scope: StudyScope,
    learnerLevel?: CefrLevel | null,
  ): Promise<string[]> {
    const query = this.selectCards(scope)
      .select('flashcard.wordId', 'wordId')
      .leftJoin(
        MemoryStateEntity,
        'state',
        'state.userId = :userId AND state.wordId = flashcard.wordId AND state.stage <> :newStage',
        { newStage: MemoryStage.NEW },
      )
      .andWhere('state.wordId IS NULL');

    const belowLevels =
      !scope.topic && learnerLevel ? getLevelsBelow(learnerLevel) : [];
    if (belowLevels.length > 0) {
      query
        .innerJoin('flashcard.word', 'word')
        .orderBy(
          'CASE WHEN word.cefrLevel IN (:...belowLevels) THEN 1 ELSE 0 END',
          'ASC',
        )
        .setParameter('belowLevels', belowLevels)
        .addOrderBy('(folder.authorId = :userId)', 'DESC')
        .addOrderBy('folder.createdAt', 'ASC')
        .addOrderBy('folder.id', 'ASC')
        .addOrderBy('topic.orderIndex', 'ASC', 'NULLS LAST')
        .addOrderBy('flashcard.createdAt', 'ASC')
        .addOrderBy('flashcard.id', 'ASC');
    } else {
      this.orderCards(query);
    }

    const rows = await query.getRawMany<{ wordId: string }>();
    return [...new Set(rows.map(({ wordId }) => wordId))];
  }

  async countStudied(userId: string, localDate: string): Promise<StudyCounts> {
    const counts = await this.dataSource
      .createQueryBuilder(ReviewLogEntity, 'log')
      .select(
        'COUNT(DISTINCT log.wordId) FILTER (WHERE log.stateBefore IS NULL)::int',
        'newWords',
      )
      .addSelect(
        `COUNT(DISTINCT log.wordId) FILTER (WHERE (log.stateBefore)->>'stage' = :reviewStage)::int`,
        'reviews',
      )
      .where('log.userId = :userId', { userId })
      .andWhere('log.localDate = :localDate', { localDate })
      .andWhere('log.status <> :undone', { undone: ReviewStatus.UNDONE })
      .setParameter('reviewStage', MemoryStage.REVIEW)
      .getRawOne<StudyCounts>();
    return counts ?? { newWords: 0, reviews: 0 };
  }

  async findCards(
    scope: StudyScope,
    wordIds: string[],
  ): Promise<StudyCardDto[]> {
    if (wordIds.length === 0) return [];
    const candidates = await this.orderCards(this.selectCards(scope))
      .select('flashcard.id', 'id')
      .addSelect('flashcard.wordId', 'wordId')
      .andWhere('flashcard.wordId IN (:...wordIds)', { wordIds })
      .getRawMany<{ id: string; wordId: string }>();
    const idByWord = new Map<string, string>();
    for (const { id, wordId } of candidates) {
      if (!idByWord.has(wordId)) idByWord.set(wordId, id);
    }
    if (idByWord.size === 0) return [];

    const cards = await this.dataSource
      .createQueryBuilder(FlashcardEntity, 'flashcard')
      .innerJoinAndSelect('flashcard.word', 'word')
      .innerJoinAndSelect('flashcard.folder', 'folder')
      .leftJoinAndSelect('flashcard.topic', 'topic')
      .leftJoinAndSelect('word.definitions', 'definition')
      .leftJoinAndSelect('definition.examples', 'example')
      .where('flashcard.id IN (:...ids)', { ids: [...idByWord.values()] })
      .getMany();
    return cards.map(toStudyCard);
  }

  private selectCards({
    userId,
    folderId,
    topic,
  }: StudyScope): SelectQueryBuilder<FlashcardEntity> {
    const query = this.dataSource
      .createQueryBuilder(FlashcardEntity, 'flashcard')
      .innerJoin('flashcard.folder', 'folder')
      .leftJoin('flashcard.topic', 'topic')
      .where(visibleFolderCondition('folder'), { userId });
    if (folderId) {
      query.andWhere('folder.id = :folderId', { folderId });
      if (topic) filterByTopic(query, folderId, topic);
    }
    return query;
  }

  private orderCards(
    query: SelectQueryBuilder<FlashcardEntity>,
  ): SelectQueryBuilder<FlashcardEntity> {
    return query
      .orderBy('(folder.authorId = :userId)', 'DESC')
      .addOrderBy('folder.createdAt', 'ASC')
      .addOrderBy('folder.id', 'ASC')
      .addOrderBy('topic.orderIndex', 'ASC', 'NULLS LAST')
      .addOrderBy('topic.createdAt', 'ASC')
      .addOrderBy('topic.id', 'ASC')
      .addOrderBy('flashcard.createdAt', 'ASC')
      .addOrderBy('flashcard.id', 'ASC');
  }
}

function toStudyCard({
  id,
  folder,
  topic,
  word,
}: FlashcardEntity): StudyCardDto {
  return {
    wordId: word.id,
    flashcardId: id,
    folderId: folder.id,
    folderName: folder.name,
    topic: topic?.name ?? null,
    term: word.term,
    phonetic: word.phonetic,
    phoneticUs: word.phoneticUs,
    phoneticUk: word.phoneticUk,
    audioUrl: word.audioUrl,
    audioUsUrl: word.audioUsUrl,
    audioUkUrl: word.audioUkUrl,
    imageUrl: word.imageUrl,
    cefrLevel: word.cefrLevel,
    cefrLevelEstimated: isCefrLevelEstimated(word.sources),
    definitions: sortByOrderIndex(word.definitions).map(toWordDefinition),
  };
}
