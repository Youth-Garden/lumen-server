import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { toI18nString } from '../../../../shared/utils';
import type {
  FolderWord,
  IVocabularyQueryRepository,
  LevelCount,
  MissedWord,
} from '../../application/ports/vocabulary-query.repository';
import { FolderTopicResponseDto } from '../../application/responses/folder-topic.response.dto';
import {
  FolderDetailResponseDto,
  FolderResponseDto,
} from '../../application/responses/folder.response.dto';
import {
  sortByOrderIndex,
  toWordDefinition,
} from '../../application/responses/word-definition.response.dto';
import {
  MemoryRating,
  type MemoryState,
  type StudyTime,
} from '../../domain/memory/memory-state';
import { ReviewKind, ReviewStatus } from '../../domain/memory/review';
import { isCefrLevelEstimated } from '../../domain/types/word-source.type';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { FolderEntity } from '../entities/folder.entity';
import { MemoryStateEntity } from '../entities/memory-state.entity';
import { ReviewLogEntity } from '../entities/review-log.entity';
import { TopicEntity } from '../entities/topic.entity';
import {
  selectVisibleWordIds,
  visibleFolderCondition,
} from './folder-visibility';
import { toMemoryState } from './memory-state.mapper';
import { filterByTopic } from './topic-filter';

interface RawFolderRow {
  id: string;
  name: unknown;
  description: unknown;
  category: unknown;
  imageUrl: string | null;
  isSystem: boolean | null;
  flashcardCount: number;
  learnedCount: number;
  dueCount: number;
}

/** SQL counterpart of isMemoryDue. Requires :now and :endOfDay. */
const IS_DUE =
  'CASE WHEN state.intervalDays < 1 THEN state.dueAt <= :now ELSE state.dueAt < :endOfDay END';

function parseI18nValue(value: unknown): I18nString {
  return toI18nString(value);
}

function parseI18nNullableValue(value: unknown): I18nString | null {
  if (value === null || value === undefined) return null;
  const res = toI18nString(value);
  return Object.keys(res).length > 0 ? res : null;
}

@Injectable()
export class VocabularyQueryRepository implements IVocabularyQueryRepository {
  constructor(
    @InjectRepository(FolderEntity)
    private readonly folderRepo: Repository<FolderEntity>,
    @InjectRepository(FlashcardEntity)
    private readonly flashcardRepo: Repository<FlashcardEntity>,
    @InjectRepository(TopicEntity)
    private readonly topicRepo: Repository<TopicEntity>,
    @InjectRepository(MemoryStateEntity)
    private readonly stateRepo: Repository<MemoryStateEntity>,
    @InjectRepository(ReviewLogEntity)
    private readonly reviewRepo: Repository<ReviewLogEntity>,
  ) {}

  async findFoldersByUserId(
    userId: string,
    time: StudyTime,
  ): Promise<FolderResponseDto[]> {
    const rows = await this.selectFolders(userId, time)
      .orderBy('folder.createdAt', 'ASC')
      .getRawMany<RawFolderRow>();
    return rows.map(toFolder);
  }

  async findFolderByIdAndUserId(
    id: string,
    userId: string,
    time: StudyTime,
  ): Promise<FolderDetailResponseDto | null> {
    const row = await this.selectFolders(userId, time)
      .andWhere('folder.id = :id', { id })
      .getRawOne<RawFolderRow>();
    return row ? toFolder(row) : null;
  }

  async findFolderTopics(
    folderId: string,
    userId: string,
    time: StudyTime,
  ): Promise<FolderTopicResponseDto[]> {
    const query = this.topicRepo
      .createQueryBuilder('topic')
      .leftJoin('topic.flashcards', 'flashcard')
      .select([
        'topic.id AS id',
        'topic.name AS name',
        'topic.imageUrl AS "imageUrl"',
        'topic.orderIndex AS "orderIndex"',
        'COUNT(flashcard.id)::int AS count',
      ])
      .where('topic.folderId = :folderId', { folderId })
      .groupBy('topic.id')
      .orderBy('topic.orderIndex', 'ASC')
      .addOrderBy('topic.createdAt', 'ASC');
    const rows = await countMemories(query, userId, time).getRawMany<{
      id: string;
      name: unknown;
      imageUrl: string | null;
      orderIndex: number;
      count: number;
      learnedCount: number;
      dueCount: number;
    }>();

    return rows.map(({ name, ...row }) => ({
      ...row,
      name: parseI18nValue(name),
      topic: parseI18nValue(name),
      topicImageUrl: row.imageUrl,
    }));
  }

  async findAllTopics(
    userId: string,
    search: string | undefined,
    page: number,
    limit: number,
  ): Promise<FolderTopicResponseDto[]> {
    const qb = this.topicRepo
      .createQueryBuilder('topic')
      .innerJoin('topic.folder', 'folder')
      .leftJoin(
        'vocab_flashcards',
        'flashcard',
        'flashcard."topicId" = topic.id',
      )
      .select([
        'topic.id AS id',
        'topic.name AS name',
        'topic."imageUrl" AS "imageUrl"',
        'topic."orderIndex" AS "orderIndex"',
        'folder.id AS "folderId"',
        'folder.name AS "folderName"',
        'COUNT(flashcard.id)::int AS count',
      ])
      .where(visibleFolderCondition('folder'), { userId })
      .groupBy('topic.id')
      .addGroupBy('topic.name::text')
      .addGroupBy('topic."imageUrl"')
      .addGroupBy('topic."orderIndex"')
      .addGroupBy('folder.id')
      .addGroupBy('folder.name::text')
      .addGroupBy('topic.created_at')
      .orderBy('topic."orderIndex"', 'ASC')
      .addOrderBy('topic.created_at', 'ASC')
      .addOrderBy('topic.id', 'ASC');

    if (search && search.trim()) {
      qb.andWhere(
        "(topic.name->>'en' ILIKE :search OR topic.name->>'vi' ILIKE :search OR folder.name->>'en' ILIKE :search OR folder.name->>'vi' ILIKE :search)",
        { search: `%${search.trim()}%` },
      );
    }

    const offset = (page - 1) * limit;
    qb.offset(offset).limit(limit);

    interface RawAllTopicRow {
      id: string;
      name: unknown;
      imageUrl: string | null;
      orderIndex: number | string;
      folderId: string;
      folderName: unknown;
      count: number | string;
    }

    const rows = await qb.getRawMany<RawAllTopicRow>();

    return rows.map((row) => {
      const parsedName = parseI18nValue(row.name);
      return {
        id: row.id,
        folderId: row.folderId,
        folderName: parseI18nValue(row.folderName),
        name: parsedName,
        topic: parsedName,
        imageUrl: row.imageUrl ?? null,
        topicImageUrl: row.imageUrl ?? null,
        orderIndex: Number(row.orderIndex ?? 0),
        count:
          typeof row.count === 'number'
            ? row.count
            : parseInt(String(row.count || '0'), 10),
        learnedCount: 0,
        dueCount: 0,
      };
    });
  }

  async findFolderWords(
    folderId: string,
    topic: string | undefined,
    page: number,
    limit: number,
  ): Promise<{ words: FolderWord[]; total: number }> {
    const query = this.flashcardRepo
      .createQueryBuilder('flashcard')
      .innerJoinAndSelect('flashcard.word', 'word')
      .leftJoinAndSelect('flashcard.topic', 'topic')
      .leftJoinAndSelect('word.definitions', 'definition')
      .leftJoinAndSelect('definition.examples', 'example')
      .where('flashcard.folderId = :folderId', { folderId });
    if (topic) filterByTopic(query, folderId, topic);

    const [flashcards, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { words: flashcards.map(toFolderWord), total };
  }

  async findMemoryStates(
    userId: string,
    wordIds: string[],
  ): Promise<Map<string, MemoryState>> {
    const states = await this.stateRepo.findBy({ userId, wordId: In(wordIds) });
    return new Map(states.map((state) => [state.wordId, toMemoryState(state)]));
  }

  async countWordsByLevel(
    userId: string,
    { now, endOfDay }: StudyTime,
  ): Promise<LevelCount[]> {
    return this.stateRepo
      .createQueryBuilder('state')
      .select('state.level', 'level')
      .addSelect('COUNT(*)::int', 'words')
      .addSelect(`(COUNT(*) FILTER (WHERE ${IS_DUE}))::int`, 'dueWords')
      .where('state.userId = :userId', { userId })
      .andWhere((query) => `state.wordId IN ${selectVisibleWordIds(query)}`)
      .setParameters({ now, endOfDay })
      .groupBy('state.level')
      .getRawMany<LevelCount>();
  }

  async findMissedWords(userId: string, limit: number): Promise<MissedWord[]> {
    const errors = 'COUNT(*) FILTER (WHERE log.rating = :again)';
    return this.reviewRepo
      .createQueryBuilder('log')
      .select('log.wordId', 'wordId')
      .addSelect(`(${errors})::int`, 'errors')
      .addSelect('COUNT(*)::int', 'reviews')
      .where('log.userId = :userId', { userId })
      .andWhere('log.status = :active', { active: ReviewStatus.ACTIVE })
      .andWhere('log.kind <> :intro', { intro: ReviewKind.INTRO })
      .andWhere((query) => `log.wordId IN ${selectVisibleWordIds(query)}`)
      .setParameter('again', MemoryRating.AGAIN)
      .groupBy('log.wordId')
      .having(`${errors} > 0`)
      .orderBy(`${errors}::float / COUNT(*)`, 'DESC')
      .addOrderBy(errors, 'DESC')
      .addOrderBy('log.wordId', 'ASC')
      .limit(limit)
      .getRawMany<MissedWord>();
  }

  private selectFolders(
    userId: string,
    time: StudyTime,
  ): SelectQueryBuilder<FolderEntity> {
    const query = this.folderRepo
      .createQueryBuilder('folder')
      .leftJoin('folder.flashcards', 'flashcard')
      .select([
        'folder.id AS id',
        'folder.name AS name',
        'folder.description AS description',
        'folder.category AS category',
        'folder.imageUrl AS "imageUrl"',
        'folder.isSystem AS "isSystem"',
        'COUNT(flashcard.id)::int AS "flashcardCount"',
      ])
      .where(visibleFolderCondition('folder'))
      .groupBy('folder.id');
    return countMemories(query, userId, time);
  }
}

/** Adds the learned and due words among the cards of each row. */
function countMemories<T extends ObjectLiteral>(
  query: SelectQueryBuilder<T>,
  userId: string,
  { now, endOfDay }: StudyTime,
): SelectQueryBuilder<T> {
  return query
    .leftJoin(
      MemoryStateEntity,
      'state',
      'state.wordId = flashcard.wordId AND state.userId = :userId',
    )
    .addSelect(
      '(COUNT(*) FILTER (WHERE state.level >= 1))::int',
      'learnedCount',
    )
    .addSelect(`(COUNT(*) FILTER (WHERE ${IS_DUE}))::int`, 'dueCount')
    .setParameters({ userId, now, endOfDay });
}

function toFolder(row: RawFolderRow): FolderResponseDto {
  return {
    id: row.id,
    name: parseI18nValue(row.name),
    description: parseI18nNullableValue(row.description),
    category: parseI18nNullableValue(row.category),
    imageUrl: row.imageUrl,
    isSystem: Boolean(row.isSystem) || row.category !== null,
    wordCount: row.flashcardCount,
    flashcardCount: row.flashcardCount,
    learnedCount: row.learnedCount,
    dueCount: row.dueCount,
  };
}

function toFolderWord({ id, word, topic }: FlashcardEntity): FolderWord {
  return {
    id,
    wordId: word.id,
    term: word.term,
    topic: topic?.name ?? null,
    topicImageUrl: topic?.imageUrl ?? null,
    phonetic: word.phonetic,
    phoneticUs: word.phoneticUs,
    phoneticUk: word.phoneticUk,
    audioUrl: word.audioUrl,
    audioUsUrl: word.audioUsUrl,
    audioUkUrl: word.audioUkUrl,
    cefrLevel: word.cefrLevel,
    cefrLevelEstimated: isCefrLevelEstimated(word.sources),
    imageUrl: word.imageUrl,
    definitions: sortByOrderIndex(word.definitions).map(toWordDefinition),
  };
}
