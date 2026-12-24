import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import type { IVocabularyQueryRepository } from '../../application/ports/vocabulary-query.repository';
import { DueWordResponseDto } from '../../application/responses/due-word.response.dto';
import { FolderTopicResponseDto } from '../../application/responses/folder-topic.response.dto';
import {
  FolderDetailResponseDto,
  FolderFlashcardsResponseDto,
  FolderResponseDto,
} from '../../application/responses/folder.response.dto';
import {
  FrequentlyMissedWordDto,
  MemoryStageDto,
  VocabularyOverviewResponseDto,
} from '../../application/responses/vocabulary-overview.response.dto';
import {
  sortByOrderIndex,
  toWordDefinition,
} from '../../application/responses/word-definition.response.dto';
import { isCefrLevelEstimated } from '../../domain/types/word-source.type';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { visibleFolderCondition } from './folder-visibility';
import { FolderEntity } from '../entities/folder.entity';
import { TopicEntity } from '../entities/topic.entity';
import { UserProgressEntity } from '../entities/user-progress.entity';

import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { toI18nString } from '../../../../shared/utils';

const DUE_PROGRESS_CONDITION = 'progress.nextReviewAt <= :now';
const STUDY_ORDER =
  'CASE WHEN progress.level = 0 THEN 0 WHEN progress.id IS NULL THEN 1 ELSE 2 END';

function isPastDue(nextReviewAt: Date | null | undefined, now: Date): boolean {
  return Boolean(nextReviewAt && nextReviewAt <= now);
}

function parseI18nValue(value: unknown): I18nString {
  return toI18nString(value);
}

function parseI18nNullableValue(value: unknown): I18nString | null {
  if (value === null || value === undefined) return null;
  const res = toI18nString(value);
  return Object.keys(res).length > 0 ? res : null;
}

function filterByTopic(
  query: SelectQueryBuilder<FlashcardEntity>,
  folderId: string,
  topic: string,
): void {
  if (isUUID(topic)) {
    query.andWhere('flashcard.topicId = :topic', { topic });
    return;
  }
  query.andWhere(
    `(flashcard.topicId IN (
        SELECT t.id FROM vocab_topics t
        WHERE t."folderId" = :folderId
          AND (t.name->>'en' = :topic OR t.name->>'vi' = :topic)
      )
      OR flashcard.topic->>'en' = :topic
      OR flashcard.topic->>'vi' = :topic)`,
    { topic, folderId },
  );
}

@Injectable()
export class VocabularyQueryRepository
  extends BaseRepository<FolderEntity>
  implements IVocabularyQueryRepository
{
  constructor(
    @InjectRepository(FolderEntity)
    private readonly folderRepo: Repository<FolderEntity>,
    @InjectRepository(UserProgressEntity)
    private readonly progressRepo: Repository<UserProgressEntity>,
    @InjectRepository(FlashcardEntity)
    private readonly flashcardRepo: Repository<FlashcardEntity>,
    @InjectRepository(TopicEntity)
    private readonly topicRepo: Repository<TopicEntity>,
  ) {
    super(folderRepo);
  }

  async findFoldersByUserId(userId: string): Promise<FolderResponseDto[]> {
    const validUserId = userId && userId !== 'undefined' ? userId : null;

    const queryBuilder = this.folderRepo
      .createQueryBuilder('folder')
      .leftJoin('folder.flashcards', 'flashcard')
      .leftJoin(
        'vocab_user_progress',
        'progress',
        'progress."flashcardId" = flashcard.id AND progress."userId" = :userId',
        { userId: validUserId },
      )
      .select([
        'folder.id AS id',
        'folder.name AS name',
        'folder.description AS description',
        'folder.category AS category',
        'folder.imageUrl AS "imageUrl"',
        'folder.isSystem AS "isSystem"',
        'folder.authorId AS "authorId"',
        'COUNT(DISTINCT flashcard.id)::int AS "flashcardCount"',
        'COUNT(DISTINCT CASE WHEN progress.level >= 1 THEN flashcard.id END)::int AS "learnedCount"',
        'COUNT(DISTINCT CASE WHEN progress.id IS NOT NULL AND progress."nextReviewAt" <= :now THEN flashcard.id END)::int AS "dueCount"',
      ])
      .setParameter('now', new Date());

    if (validUserId) {
      queryBuilder.where(visibleFolderCondition('folder'), {
        userId: validUserId,
      });
    } else {
      queryBuilder.where(
        'folder.category IS NOT NULL OR folder.isSystem = true',
      );
    }

    interface RawFolderRow {
      id: string;
      name: unknown;
      description: unknown;
      category: unknown;
      imageUrl: string | null;
      isSystem: boolean | null;
      authorId: string;
      flashcardCount: number | string;
      learnedCount: number | string;
      dueCount: number | string;
    }

    const rawResults = await queryBuilder
      .groupBy('folder.id')
      .addGroupBy('folder.name::text')
      .addGroupBy('folder.description::text')
      .addGroupBy('folder.category::text')
      .addGroupBy('folder.imageUrl')
      .addGroupBy('folder.isSystem')
      .addGroupBy('folder.authorId')
      .addGroupBy('folder.createdAt')
      .orderBy('folder.createdAt', 'ASC')
      .getRawMany<RawFolderRow>();

    return rawResults.map((row) => ({
      id: row.id,
      name: parseI18nValue(row.name),
      description: parseI18nNullableValue(row.description),
      category: parseI18nNullableValue(row.category),
      imageUrl: row.imageUrl ?? null,
      isSystem: Boolean(row.isSystem) || row.category !== null,
      wordCount:
        typeof row.flashcardCount === 'number'
          ? row.flashcardCount
          : parseInt(String(row.flashcardCount || '0'), 10),
      flashcardCount:
        typeof row.flashcardCount === 'number'
          ? row.flashcardCount
          : parseInt(String(row.flashcardCount || '0'), 10),
      learnedCount:
        typeof row.learnedCount === 'number'
          ? row.learnedCount
          : parseInt(String(row.learnedCount || '0'), 10),
      dueCount:
        typeof row.dueCount === 'number'
          ? row.dueCount
          : parseInt(String(row.dueCount || '0'), 10),
    }));
  }

  async findFolderByIdAndUserId(
    id: string,
    userId: string,
  ): Promise<FolderDetailResponseDto | null> {
    if (!id || id === 'undefined') return null;

    const validUserId = userId && userId !== 'undefined' ? userId : null;

    interface RawFolderRow {
      id: string;
      name: unknown;
      description: unknown;
      category: unknown;
      imageUrl: string | null;
      isSystem: boolean | null;
      authorId: string;
      flashcardCount: number | string;
      learnedCount: number | string;
      dueCount: number | string;
    }

    const qb = this.folderRepo
      .createQueryBuilder('folder')
      .leftJoin('folder.flashcards', 'flashcard')
      .leftJoin(
        'vocab_user_progress',
        'progress',
        'progress."flashcardId" = flashcard.id AND progress."userId" = :userId',
        { userId: validUserId },
      )
      .select([
        'folder.id AS id',
        'folder.name AS name',
        'folder.description AS description',
        'folder.category AS category',
        'folder.imageUrl AS "imageUrl"',
        'folder.isSystem AS "isSystem"',
        'folder.authorId AS "authorId"',
        'COUNT(DISTINCT flashcard.id)::int AS "flashcardCount"',
        'COUNT(DISTINCT CASE WHEN progress.level >= 1 THEN flashcard.id END)::int AS "learnedCount"',
        'COUNT(DISTINCT CASE WHEN progress.id IS NOT NULL AND progress."nextReviewAt" <= :now THEN flashcard.id END)::int AS "dueCount"',
      ])
      .setParameter('now', new Date())
      .groupBy('folder.id')
      .addGroupBy('folder.name::text')
      .addGroupBy('folder.description::text')
      .addGroupBy('folder.category::text')
      .addGroupBy('folder.imageUrl')
      .addGroupBy('folder.isSystem')
      .addGroupBy('folder.authorId');

    if (validUserId) {
      qb.where(`folder.id = :id AND ${visibleFolderCondition('folder')}`, {
        id,
        userId: validUserId,
      });
    } else {
      qb.where(
        'folder.id = :id AND (folder.category IS NOT NULL OR folder.isSystem = true)',
        { id },
      );
    }

    const row = await qb.getRawOne<RawFolderRow>();
    if (!row) return null;

    return {
      id: row.id,
      name: parseI18nValue(row.name),
      description: parseI18nNullableValue(row.description),
      category: parseI18nNullableValue(row.category),
      imageUrl: row.imageUrl ?? null,
      isSystem: Boolean(row.isSystem) || row.category !== null,
      wordCount:
        typeof row.flashcardCount === 'number'
          ? row.flashcardCount
          : parseInt(String(row.flashcardCount || '0'), 10),
      flashcardCount:
        typeof row.flashcardCount === 'number'
          ? row.flashcardCount
          : parseInt(String(row.flashcardCount || '0'), 10),
      learnedCount:
        typeof row.learnedCount === 'number'
          ? row.learnedCount
          : parseInt(String(row.learnedCount || '0'), 10),
      dueCount:
        typeof row.dueCount === 'number'
          ? row.dueCount
          : parseInt(String(row.dueCount || '0'), 10),
    };
  }

  async findFolderTopics(
    folderId: string,
    userId: string,
  ): Promise<FolderTopicResponseDto[]> {
    if (!folderId || folderId === 'undefined') return [];
    const validUserId = userId && userId !== 'undefined' ? userId : null;

    interface RawTopicRow {
      id: string;
      name: unknown;
      imageUrl: string | null;
      orderIndex: number | string;
      count: number | string;
      learnedCount: number | string;
      dueCount: number | string;
    }

    const qb = this.topicRepo
      .createQueryBuilder('topic')
      .leftJoin('topic.flashcards', 'flashcard')
      .leftJoin(
        'vocab_user_progress',
        'progress',
        'progress."flashcardId" = flashcard.id AND progress."userId" = :userId',
        { userId: validUserId },
      )
      .select([
        'topic.id AS id',
        'topic.name AS name',
        'topic.imageUrl AS "imageUrl"',
        'topic.orderIndex AS "orderIndex"',
        'COUNT(DISTINCT flashcard.id)::int AS count',
        'COUNT(DISTINCT CASE WHEN progress.level >= 1 THEN flashcard.id END)::int AS "learnedCount"',
        'COUNT(DISTINCT CASE WHEN progress.id IS NOT NULL AND progress."nextReviewAt" <= :now THEN flashcard.id END)::int AS "dueCount"',
      ])
      .setParameter('now', new Date())
      .where('topic."folderId" = :folderId', { folderId })
      .groupBy('topic.id')
      .addGroupBy('topic.name::text')
      .addGroupBy('topic.imageUrl')
      .addGroupBy('topic.orderIndex')
      .addGroupBy('topic.created_at')
      .orderBy('topic.orderIndex', 'ASC')
      .addOrderBy('topic.created_at', 'ASC');

    const rows = await qb.getRawMany<RawTopicRow>();

    return rows.map((row) => {
      const parsedName = parseI18nValue(row.name);
      return {
        id: row.id,
        name: parsedName,
        topic: parsedName,
        imageUrl: row.imageUrl ?? null,
        topicImageUrl: row.imageUrl ?? null,
        orderIndex: Number(row.orderIndex ?? 0),
        count:
          typeof row.count === 'number'
            ? row.count
            : parseInt(String(row.count || '0'), 10),
        learnedCount:
          typeof row.learnedCount === 'number'
            ? row.learnedCount
            : parseInt(String(row.learnedCount || '0'), 10),
        dueCount:
          typeof row.dueCount === 'number'
            ? row.dueCount
            : parseInt(String(row.dueCount || '0'), 10),
      };
    });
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

  async findFlashcardsByFolderAndTopic(
    folderId: string,
    userId: string,
    topic: string | undefined,
    page: number,
    limit: number,
  ): Promise<FolderFlashcardsResponseDto> {
    if (!folderId || folderId === 'undefined')
      return new PaginatedResponseDto([], 0, page, limit);
    const validUserId = userId && userId !== 'undefined' ? userId : null;
    const offset = (page - 1) * limit;

    const qb = this.flashcardRepo
      .createQueryBuilder('flashcard')
      .innerJoinAndSelect('flashcard.word', 'word')
      .leftJoinAndSelect('word.definitions', 'definition')
      .leftJoinAndSelect('definition.examples', 'example')
      .where('flashcard."folderId" = :folderId', { folderId });

    if (topic) filterByTopic(qb, folderId, topic);

    if (validUserId) {
      qb.leftJoinAndSelect(
        'flashcard.progresses',
        'progress',
        'progress.userId = :userId',
        { userId: validUserId },
      );
    }

    const total = await qb.getCount();
    const flashcards = await qb.skip(offset).take(limit).getMany();

    const now = new Date();
    const items = flashcards.map((flashcard) => ({
      id: flashcard.id,
      wordId: flashcard.word.id,
      term: flashcard.word.term,
      topic: flashcard.topic || flashcard.word.topic || null,
      topicImageUrl:
        flashcard.topicImageUrl || flashcard.word.topicImageUrl || null,
      phonetic: flashcard.word.phonetic,
      phoneticUs: flashcard.word.phoneticUs,
      phoneticUk: flashcard.word.phoneticUk,
      audioUrl: flashcard.word.audioUrl,
      audioUsUrl: flashcard.word.audioUsUrl,
      audioUkUrl: flashcard.word.audioUkUrl,
      cefrLevel: flashcard.word.cefrLevel,
      cefrLevelEstimated: isCefrLevelEstimated(flashcard.word.sources),
      imageUrl: flashcard.word.imageUrl,
      level: flashcard.progresses?.[0]?.level ?? 0,
      learningStep: flashcard.progresses?.[0]?.learningStep ?? 0,
      masteryScore: flashcard.progresses?.[0]?.masteryScore ?? 0,
      isWilted: isPastDue(flashcard.progresses?.[0]?.nextReviewAt, now),
      definitions: sortByOrderIndex(flashcard.word.definitions).map(
        toWordDefinition,
      ),
    }));

    return new PaginatedResponseDto(items, total, page, limit);
  }

  async findDueWords(
    userId: string,
    folderId: string | undefined,
    page: number,
    limit: number,
    includeNew?: boolean,
    topic?: string,
  ): Promise<DueWordResponseDto[]> {
    const validUserId = userId && userId !== 'undefined' ? userId : null;
    const validFolderId =
      folderId && folderId !== 'undefined' ? folderId : null;

    if (!validUserId) return [];

    const now = new Date();
    const offset = (page - 1) * limit;

    const queryBuilder = this.flashcardRepo
      .createQueryBuilder('flashcard')
      .innerJoinAndSelect('flashcard.word', 'word')
      .leftJoinAndSelect('word.definitions', 'definition')
      .leftJoinAndSelect('definition.examples', 'example')
      .innerJoinAndSelect('flashcard.folder', 'folder')
      .leftJoinAndSelect(
        'flashcard.progresses',
        'progress',
        'progress.userId = :userId',
        { userId: validUserId },
      )
      .where(visibleFolderCondition('folder'));

    if (validFolderId) {
      queryBuilder.andWhere('folder.id = :folderId', {
        folderId: validFolderId,
      });
      if (topic) filterByTopic(queryBuilder, validFolderId, topic);
    }

    if (includeNew) {
      queryBuilder.andWhere(
        `(progress.id IS NULL OR progress.level = 0 OR ${DUE_PROGRESS_CONDITION})`,
        { now },
      );
      queryBuilder
        .addSelect(STUDY_ORDER, 'study_order')
        .orderBy('study_order', 'ASC')
        .addOrderBy('progress.nextReviewAt', 'ASC', 'NULLS FIRST');
    } else {
      queryBuilder.andWhere(DUE_PROGRESS_CONDITION, { now });
      queryBuilder.orderBy('progress.nextReviewAt', 'ASC');
    }

    queryBuilder.addOrderBy('flashcard.id', 'ASC').skip(offset).take(limit);

    const flashcards = await queryBuilder.getMany();

    return flashcards.map((fc) => {
      const progress = fc.progresses?.[0];
      return {
        flashcardId: fc.id,
        wordId: fc.word.id,
        term: fc.word.term,
        folderId: fc.folder.id,
        folderName: parseI18nValue(fc.folder.name),
        masteryScore: progress?.masteryScore ?? 0,
        level: progress?.level ?? 0,
        isWilted: isPastDue(progress?.nextReviewAt, now),
        learningStep: progress?.learningStep ?? 0,
        reviewCountAtCurrentLevel: progress?.reviewCountAtCurrentLevel ?? 0,
        intervalDays: progress?.intervalDays ?? 0,
        nextReviewAt: progress?.nextReviewAt || null,
        phonetic: fc.word.phonetic,
        phoneticUs: fc.word.phoneticUs,
        phoneticUk: fc.word.phoneticUk,
        audioUrl: fc.word.audioUrl,
        audioUsUrl: fc.word.audioUsUrl,
        audioUkUrl: fc.word.audioUkUrl,
        cefrLevel: fc.word.cefrLevel,
        cefrLevelEstimated: isCefrLevelEstimated(fc.word.sources),
        imageUrl: fc.word.imageUrl,
        definitions: sortByOrderIndex(fc.word.definitions).map(
          toWordDefinition,
        ),
      };
    });
  }

  async getOverview(userId: string): Promise<VocabularyOverviewResponseDto> {
    const validUserId = userId && userId !== 'undefined' ? userId : null;
    if (!validUserId) {
      return new VocabularyOverviewResponseDto(
        0,
        0,
        [
          new MemoryStageDto(1, 0),
          new MemoryStageDto(2, 0),
          new MemoryStageDto(3, 0),
          new MemoryStageDto(4, 0),
          new MemoryStageDto(5, 0),
        ],
        [],
      );
    }

    const now = new Date();
    const stagesRaw = await this.progressRepo
      .createQueryBuilder('progress')
      .select('progress.level', 'level')
      .addSelect('COUNT(progress.id)::int', 'count')
      .innerJoin('progress.flashcard', 'flashcard')
      .innerJoin('flashcard.folder', 'folder')
      .where('progress.userId = :userId', { userId: validUserId })
      .andWhere('progress.level >= 1')
      .andWhere(visibleFolderCondition('folder'))
      .groupBy('progress.level')
      .getRawMany<{ level: number; count: number }>();

    const stageCounts = new Map(
      stagesRaw.map(({ level, count }) => [level, count]),
    );
    const totalLearnedWords = stagesRaw.reduce(
      (sum, { count }) => sum + count,
      0,
    );

    const memoryLevels = [
      new MemoryStageDto(1, stageCounts.get(1) ?? 0),
      new MemoryStageDto(2, stageCounts.get(2) ?? 0),
      new MemoryStageDto(3, stageCounts.get(3) ?? 0),
      new MemoryStageDto(4, stageCounts.get(4) ?? 0),
      new MemoryStageDto(5, stageCounts.get(5) ?? 0),
    ];

    const missedRaw = await this.progressRepo
      .createQueryBuilder('progress')
      .innerJoin('progress.flashcard', 'flashcard')
      .innerJoin('flashcard.folder', 'folder')
      .innerJoin('flashcard.word', 'word')
      .leftJoin('word.definitions', 'definition', 'definition.orderIndex = 0')
      .where('progress.userId = :userId', { userId: validUserId })
      .andWhere(visibleFolderCondition('folder'))
      .andWhere(`(${DUE_PROGRESS_CONDITION} OR progress.masteryScore < 60)`, {
        now,
      })
      .select([
        'flashcard.id AS flashcard_id',
        'word.id AS word_id',
        'word.term AS word_term',
        'word.phonetic AS word_phonetic',
        'word.audioUrl AS word_audio_url',
        'word.audioUsUrl AS word_audio_us_url',
        'word.imageUrl AS word_image_url',
        'progress.masteryScore AS progress_mastery_score',
        `COALESCE(${DUE_PROGRESS_CONDITION}, false) AS progress_is_wilted`,
        'definition.partOfSpeech AS def_part_of_speech',
        'definition.definition AS def_definition',
      ])
      .orderBy('progress_is_wilted', 'DESC')
      .addOrderBy('progress.masteryScore', 'ASC')
      .addOrderBy('progress.lastReviewedAt', 'DESC')
      .limit(10)
      .getRawMany<{
        flashcard_id: string;
        word_id: string;
        word_term: string;
        word_phonetic: string | null;
        word_audio_url: string | null;
        word_audio_us_url: string | null;
        word_image_url: string | null;
        progress_mastery_score: number | null;
        progress_is_wilted: boolean;
        def_part_of_speech: string | null;
        def_definition: unknown;
      }>();

    const seenTerms = new Set<string>();
    const frequentlyMissedWords: FrequentlyMissedWordDto[] = [];

    for (const row of missedRaw) {
      const termLower = (row.word_term || '').toLowerCase().trim();
      if (!termLower || seenTerms.has(termLower)) continue;
      seenTerms.add(termLower);

      const mastery = Number(row.progress_mastery_score ?? 0);
      const errorRate = Math.min(95, Math.max(15, Math.round(100 - mastery)));

      frequentlyMissedWords.push(
        new FrequentlyMissedWordDto({
          flashcardId: row.flashcard_id,
          wordId: row.word_id,
          term: row.word_term,
          partOfSpeech: row.def_part_of_speech || null,
          definition: parseI18nNullableValue(row.def_definition),
          phonetic: row.word_phonetic || null,
          audioUrl: row.word_audio_url || null,
          audioUsUrl: row.word_audio_us_url || null,
          imageUrl: row.word_image_url || null,
          errorRate,
          masteryScore: mastery,
          isWilted: row.progress_is_wilted,
        }),
      );

      if (frequentlyMissedWords.length >= 3) break;
    }

    const dueCountRaw = await this.progressRepo
      .createQueryBuilder('progress')
      .innerJoin('progress.flashcard', 'flashcard')
      .innerJoin('flashcard.folder', 'folder')
      .where('progress.userId = :userId', { userId: validUserId })
      .andWhere(visibleFolderCondition('folder'))
      .andWhere(DUE_PROGRESS_CONDITION, { now })
      .getCount();

    return new VocabularyOverviewResponseDto(
      totalLearnedWords,
      dueCountRaw,
      memoryLevels,
      frequentlyMissedWords,
    );
  }
}
