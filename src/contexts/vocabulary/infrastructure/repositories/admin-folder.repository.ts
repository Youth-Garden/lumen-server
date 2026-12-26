import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import {
  AUDIT_LOG_WRITER,
  AuditTargetType,
  type AuditEntry,
  type IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import {
  MEDIA_LIBRARY,
  MediaKind,
  type IMediaLibrary,
} from '../../../../shared/application/ports/media-library';
import { Permission } from '../../../../shared/constants/enums';
import {
  AdminEx,
  AppException,
  invalidField,
} from '../../../../shared/domain/exceptions';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import {
  Locale,
  type I18nString,
} from '../../../../shared/domain/types/translation.type';
import { RequestContext } from '../../../../shared/infrastructure/database/request-context';
import type { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import {
  type AdminFolderDetail,
  type AdminFolderItem,
  type AdminFolderPageFilter,
  type AdminTopicItem,
  type FolderDeleteImpact,
  type IAdminFolderRepository,
  type SaveAdminFolderInput,
  type SaveAdminTopicInput,
} from '../../application/ports/admin-folder.repository';
import type { WordSelection } from '../../application/ports/admin-word.repository';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { FolderEntity } from '../entities/folder.entity';
import { MemoryStateEntity } from '../entities/memory-state.entity';
import {
  SeedExclusionEntity,
  SeedExclusionKind,
} from '../entities/seed-exclusion.entity';
import { TopicEntity } from '../entities/topic.entity';
import { WordEntity } from '../entities/word.entity';
import { filterAdminWords } from './admin-word-filter';

const MAX_SELECTED_WORDS = 6000;

const SORT_COLUMNS = {
  name: "LOWER(COALESCE(folder.name->>'en', ''))",
  updatedAt: 'folder.updatedAt',
} as const;

const toPattern = (search: string) =>
  `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;

const cardExclusionKey = (folderId: string, term: string) =>
  `${folderId}:${term.toLowerCase()}`;

@Injectable()
export class AdminFolderRepository implements IAdminFolderRepository {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(AUDIT_LOG_WRITER) private readonly auditLog: IAuditLogWriter,
    @Inject(MEDIA_LIBRARY) private readonly mediaLibrary: IMediaLibrary,
  ) {}

  async findPage({
    search,
    sort,
    page,
    limit,
  }: AdminFolderPageFilter): Promise<PaginatedResult<AdminFolderItem>> {
    const query = this.dataSource
      .createQueryBuilder(FolderEntity, 'folder')
      .where('folder.isSystem = true');

    if (search) {
      query.andWhere(
        `(folder.name->>'en' ILIKE :pattern OR folder.name->>'vi' ILIKE :pattern)`,
        { pattern: toPattern(search) },
      );
    }

    const total = await query.clone().getCount();
    const field = sort.replace('-', '') as keyof typeof SORT_COLUMNS;
    const rows = await query
      .select('folder.id', 'id')
      .addSelect('folder.name', 'name')
      .addSelect('folder.category', 'category')
      .addSelect('folder.imageUrl', 'imageUrl')
      .addSelect('folder.updatedAt', 'updatedAt')
      .addSelect('folder.version', 'version')
      .addSelect(
        '(SELECT COUNT(*)::int FROM vocab_flashcards card WHERE card."folderId" = folder.id)',
        'wordCount',
      )
      .addSelect(
        '(SELECT COUNT(*)::int FROM vocab_topics topic WHERE topic."folderId" = folder.id)',
        'topicCount',
      )
      .orderBy(SORT_COLUMNS[field], sort.startsWith('-') ? 'DESC' : 'ASC')
      .addOrderBy('folder.id', 'ASC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<AdminFolderItem>();

    return { items: rows, total };
  }

  async findById(id: string): Promise<AdminFolderDetail | null> {
    const folder = await this.dataSource
      .getRepository(FolderEntity)
      .findOne({ where: { id, isSystem: true } });
    if (!folder) return null;

    const [wordCount, topics] = await Promise.all([
      this.dataSource
        .getRepository(FlashcardEntity)
        .countBy({ folderId: folder.id }),
      this.dataSource
        .createQueryBuilder(TopicEntity, 'topic')
        .select('topic.id', 'id')
        .addSelect('topic.name', 'name')
        .addSelect('topic.imageUrl', 'imageUrl')
        .addSelect('topic.version', 'version')
        .addSelect(
          '(SELECT COUNT(*)::int FROM vocab_flashcards card WHERE card."topicId" = topic.id)',
          'wordCount',
        )
        .where('topic.folderId = :folderId', { folderId: folder.id })
        .orderBy('topic.orderIndex', 'ASC')
        .addOrderBy('topic.id', 'ASC')
        .getRawMany<AdminTopicItem>(),
    ]);

    return {
      id: folder.id,
      name: folder.name,
      description: folder.description,
      category: folder.category,
      imageUrl: folder.imageUrl,
      wordCount,
      updatedAt: folder.updatedAt,
      version: folder.version,
      topics,
    };
  }

  async findImpact(id: string): Promise<FolderDeleteImpact | null> {
    const exists = await this.dataSource
      .getRepository(FolderEntity)
      .existsBy({ id, isSystem: true });
    if (!exists) return null;

    const [words, topics, learnerRow] = await Promise.all([
      this.dataSource.getRepository(FlashcardEntity).countBy({ folderId: id }),
      this.dataSource.getRepository(TopicEntity).countBy({ folderId: id }),
      this.dataSource
        .createQueryBuilder(MemoryStateEntity, 'state')
        .select('COUNT(DISTINCT state.userId)::int', 'learners')
        .where(
          `state.wordId IN (SELECT card."wordId" FROM vocab_flashcards card WHERE card."folderId" = :folderId)`,
          { folderId: id },
        )
        .getRawOne<{ learners: number }>(),
    ]);

    return {
      words,
      topics,
      learners: learnerRow?.learners ?? 0,
    };
  }

  async createFolder(input: SaveAdminFolderInput): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      await this.ensureUniqueFolderName(manager, input.name);
      if (input.imageUrl) {
        await this.mediaLibrary.requireAssets(manager, MediaKind.IMAGE, [
          input.imageUrl,
        ]);
      }

      const actorId = RequestContext.getUserId();
      if (!actorId) throw new AppException(VocabEx.FolderNotFound);
      const saved = await manager.save(
        FolderEntity,
        manager.create(FolderEntity, {
          name: input.name,
          description: input.description,
          category: input.category,
          imageUrl: input.imageUrl,
          isSystem: true,
          authorId: actorId,
          createdBy: actorId,
          updatedBy: actorId,
        }),
      );

      await this.auditLog.write(manager, {
        action: Permission.FOLDER_CREATE,
        targetType: AuditTargetType.FOLDER,
        targetId: saved.id,
        targetLabel: saved.name[Locale.EN] ?? '',
        before: null,
        after: {
          name: saved.name,
          description: saved.description,
          category: saved.category,
          imageUrl: saved.imageUrl,
        },
      });
      return saved.id;
    });
  }

  async updateFolder(
    id: string,
    version: number,
    input: SaveAdminFolderInput,
  ): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const folder = await this.lockSystemFolder(manager, id);
      if (folder.version !== version) {
        throw new AppException(AdminEx.VersionConflict);
      }
      await this.ensureUniqueFolderName(manager, input.name, folder.id);
      if (input.imageUrl && input.imageUrl !== folder.imageUrl) {
        await this.mediaLibrary.requireAssets(manager, MediaKind.IMAGE, [
          input.imageUrl,
        ]);
      }

      const before = {
        name: folder.name,
        description: folder.description,
        category: folder.category,
        imageUrl: folder.imageUrl,
      };
      const nextVersion = folder.version + 1;
      await manager.update(
        FolderEntity,
        { id: folder.id },
        {
          name: input.name,
          description: input.description,
          category: input.category,
          imageUrl: input.imageUrl,
          version: nextVersion,
          updatedBy: RequestContext.getUserId(),
        },
      );

      await this.auditLog.write(manager, {
        action: Permission.FOLDER_UPDATE,
        targetType: AuditTargetType.FOLDER,
        targetId: folder.id,
        targetLabel: input.name[Locale.EN] ?? '',
        before,
        after: {
          name: input.name,
          description: input.description,
          category: input.category,
          imageUrl: input.imageUrl,
        },
      });
      return nextVersion;
    });
  }

  async deleteFolder(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const folder = await this.lockSystemFolder(manager, id);
      await manager.delete(FolderEntity, { id: folder.id });
      await this.exclude(manager, SeedExclusionKind.FOLDER, [folder.id]);
      await this.auditLog.write(manager, {
        action: Permission.FOLDER_DELETE,
        targetType: AuditTargetType.FOLDER,
        targetId: folder.id,
        targetLabel: folder.name[Locale.EN] ?? '',
        before: {
          name: folder.name,
          category: folder.category,
          imageUrl: folder.imageUrl,
        },
        after: null,
      });
    });
  }

  async addWords(
    folderId: string,
    selection: WordSelection,
    topicId?: string,
  ): Promise<BulkResultResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const folder = await this.lockSystemFolder(manager, folderId);
      if (topicId) {
        await this.ensureTopicInFolder(manager, folder.id, topicId);
      }

      const selected = await this.selectWords(manager, selection);
      const wordIds = selected.map(({ id }) => id);
      const existingCards = await manager.find(FlashcardEntity, {
        select: { wordId: true },
        where: { folderId: folder.id, wordId: In(wordIds) },
      });
      const existingSet = new Set(existingCards.map(({ wordId }) => wordId));
      const toAdd = selected.filter(({ id }) => !existingSet.has(id));

      if (toAdd.length > 0) {
        const actorId = RequestContext.getUserId();
        await manager.insert(
          FlashcardEntity,
          toAdd.map(({ id }) => ({
            folderId: folder.id,
            wordId: id,
            topicId: topicId ?? null,
            createdBy: actorId,
            updatedBy: actorId,
          })),
        );
        await manager.delete(SeedExclusionEntity, {
          kind: SeedExclusionKind.CARD,
          key: In(toAdd.map(({ term }) => cardExclusionKey(folder.id, term))),
        });

        const batchId = randomUUID();
        const entries: AuditEntry[] = toAdd.map(({ id, term }) => ({
          action: Permission.FOLDER_UPDATE,
          targetType: AuditTargetType.FOLDER,
          targetId: folder.id,
          targetLabel: folder.name[Locale.EN] ?? '',
          before: null,
          after: { addedWordId: id, term, topicId: topicId ?? null },
          batchId,
        }));
        await this.auditLog.write(manager, ...entries);
      }

      return {
        changed: toAdd.length,
        unchanged: selected.length - toAdd.length,
      };
    });
  }

  async removeWords(
    folderId: string,
    selection: WordSelection,
  ): Promise<BulkResultResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const folder = await this.lockSystemFolder(manager, folderId);
      const selected = await this.selectWords(manager, selection);
      const wordIds = selected.map(({ id }) => id);
      const existingCards = await manager.find(FlashcardEntity, {
        select: { id: true, wordId: true },
        where: { folderId: folder.id, wordId: In(wordIds) },
      });

      const byWordId = new Map(selected.map((word) => [word.id, word]));
      if (existingCards.length > 0) {
        await manager.delete(FlashcardEntity, {
          id: In(existingCards.map(({ id }) => id)),
        });
        await this.exclude(
          manager,
          SeedExclusionKind.CARD,
          existingCards
            .map(({ wordId }) => byWordId.get(wordId))
            .filter((word): word is { id: string; term: string } =>
              Boolean(word),
            )
            .map(({ term }) => cardExclusionKey(folder.id, term)),
        );

        const batchId = randomUUID();
        const entries: AuditEntry[] = existingCards.map(({ wordId }) => ({
          action: Permission.FOLDER_UPDATE,
          targetType: AuditTargetType.FOLDER,
          targetId: folder.id,
          targetLabel: folder.name[Locale.EN] ?? '',
          before: {
            wordId,
            term: byWordId.get(wordId)?.term ?? '',
          },
          after: null,
          batchId,
        }));
        await this.auditLog.write(manager, ...entries);
      }

      return {
        changed: existingCards.length,
        unchanged: selected.length - existingCards.length,
      };
    });
  }

  async moveWords(
    folderId: string,
    selection: WordSelection,
    topicId: string | null,
  ): Promise<BulkResultResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const folder = await this.lockSystemFolder(manager, folderId);
      if (topicId !== null) {
        await this.ensureTopicInFolder(manager, folder.id, topicId);
      }

      const selected = await this.selectWords(manager, selection);
      const wordIds = selected.map(({ id }) => id);
      const cards = await manager.find(FlashcardEntity, {
        select: { id: true, wordId: true, topicId: true },
        where: { folderId: folder.id, wordId: In(wordIds) },
      });
      const toMove = cards.filter((card) => card.topicId !== topicId);

      if (toMove.length > 0) {
        await manager.update(
          FlashcardEntity,
          { id: In(toMove.map(({ id }) => id)) },
          { topicId, updatedBy: RequestContext.getUserId() },
        );
        const batchId = randomUUID();
        const entries: AuditEntry[] = toMove.map((card) => ({
          action: Permission.TOPIC_UPDATE,
          targetType: AuditTargetType.FOLDER,
          targetId: folder.id,
          targetLabel: folder.name[Locale.EN] ?? '',
          before: { wordId: card.wordId, topicId: card.topicId },
          after: { wordId: card.wordId, topicId },
          batchId,
        }));
        await this.auditLog.write(manager, ...entries);
      }

      return {
        changed: toMove.length,
        unchanged: selected.length - toMove.length,
      };
    });
  }

  async createTopic(
    folderId: string,
    input: SaveAdminTopicInput,
  ): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      const folder = await this.lockSystemFolder(manager, folderId);
      await this.ensureUniqueTopicName(manager, folder.id, input.name);
      if (input.imageUrl) {
        await this.mediaLibrary.requireAssets(manager, MediaKind.IMAGE, [
          input.imageUrl,
        ]);
      }

      const maxRow = await manager
        .createQueryBuilder(TopicEntity, 'topic')
        .select('COALESCE(MAX(topic.orderIndex), -1)::int', 'maxOrder')
        .where('topic.folderId = :folderId', { folderId: folder.id })
        .getRawOne<{ maxOrder: number }>();

      const actorId = RequestContext.getUserId();
      const saved = await manager.save(
        TopicEntity,
        manager.create(TopicEntity, {
          folderId: folder.id,
          name: input.name,
          imageUrl: input.imageUrl,
          orderIndex: (maxRow?.maxOrder ?? -1) + 1,
          createdBy: actorId,
          updatedBy: actorId,
        }),
      );

      await this.auditLog.write(manager, {
        action: Permission.TOPIC_CREATE,
        targetType: AuditTargetType.TOPIC,
        targetId: saved.id,
        targetLabel: saved.name[Locale.EN] ?? '',
        before: null,
        after: {
          folderId: folder.id,
          name: saved.name,
          imageUrl: saved.imageUrl,
        },
      });
      return saved.id;
    });
  }

  async updateTopic(
    id: string,
    version: number,
    input: SaveAdminTopicInput,
  ): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const topic = await this.lockSystemTopic(manager, id);
      if (topic.version !== version) {
        throw new AppException(AdminEx.VersionConflict);
      }
      await this.ensureUniqueTopicName(
        manager,
        topic.folderId,
        input.name,
        topic.id,
      );
      if (input.imageUrl && input.imageUrl !== topic.imageUrl) {
        await this.mediaLibrary.requireAssets(manager, MediaKind.IMAGE, [
          input.imageUrl,
        ]);
      }

      const before = { name: topic.name, imageUrl: topic.imageUrl };
      const nextVersion = topic.version + 1;
      await manager.update(
        TopicEntity,
        { id: topic.id },
        {
          name: input.name,
          imageUrl: input.imageUrl,
          version: nextVersion,
          updatedBy: RequestContext.getUserId(),
        },
      );

      await this.auditLog.write(manager, {
        action: Permission.TOPIC_UPDATE,
        targetType: AuditTargetType.TOPIC,
        targetId: topic.id,
        targetLabel: input.name[Locale.EN] ?? '',
        before,
        after: { name: input.name, imageUrl: input.imageUrl },
      });
      return nextVersion;
    });
  }

  async reorderTopics(folderId: string, topicIds: string[]): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const folder = await this.lockSystemFolder(manager, folderId);
      const current = await manager.find(TopicEntity, {
        where: { folderId: folder.id },
        order: { orderIndex: 'ASC', id: 'ASC' },
      });

      const currentIds = new Set(current.map(({ id }) => id));
      if (
        current.length !== topicIds.length ||
        topicIds.some((id) => !currentIds.has(id))
      ) {
        throw new AppException(VocabEx.TopicOrderChanged);
      }

      const actorId = RequestContext.getUserId();
      for (const [orderIndex, topicId] of topicIds.entries()) {
        await manager.update(
          TopicEntity,
          { id: topicId },
          { orderIndex, updatedBy: actorId },
        );
      }

      await this.auditLog.write(manager, {
        action: Permission.TOPIC_UPDATE,
        targetType: AuditTargetType.FOLDER,
        targetId: folder.id,
        targetLabel: folder.name[Locale.EN] ?? '',
        before: { topicIds: current.map(({ id }) => id) },
        after: { topicIds },
      });
    });
  }

  async deleteTopic(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const topic = await this.lockSystemTopic(manager, id);
      await manager.update(
        FlashcardEntity,
        { topicId: topic.id },
        { topicId: null, updatedBy: RequestContext.getUserId() },
      );
      await manager.delete(TopicEntity, { id: topic.id });
      await this.exclude(manager, SeedExclusionKind.TOPIC, [topic.id]);
      await this.auditLog.write(manager, {
        action: Permission.TOPIC_DELETE,
        targetType: AuditTargetType.TOPIC,
        targetId: topic.id,
        targetLabel: topic.name[Locale.EN] ?? '',
        before: {
          folderId: topic.folderId,
          name: topic.name,
          imageUrl: topic.imageUrl,
        },
        after: null,
      });
    });
  }

  private async lockSystemFolder(
    manager: EntityManager,
    id: string,
  ): Promise<FolderEntity> {
    const folder = await manager.findOne(FolderEntity, {
      where: { id, isSystem: true },
      lock: { mode: 'pessimistic_write' },
    });
    if (!folder) throw new AppException(VocabEx.FolderNotFound);
    return folder;
  }

  private async lockSystemTopic(
    manager: EntityManager,
    id: string,
  ): Promise<TopicEntity> {
    const topic = await manager
      .createQueryBuilder(TopicEntity, 'topic')
      .innerJoin('topic.folder', 'folder')
      .where('topic.id = :id', { id })
      .andWhere('folder.isSystem = true')
      .setLock('pessimistic_write', undefined, ['topic'])
      .getOne();
    if (!topic) throw new AppException(VocabEx.TopicNotFound);
    return topic;
  }

  private async ensureTopicInFolder(
    manager: EntityManager,
    folderId: string,
    topicId: string,
  ): Promise<void> {
    const exists = await manager
      .getRepository(TopicEntity)
      .existsBy({ id: topicId, folderId });
    if (!exists) {
      throw invalidField('topic does not belong to this folder', 'topicId');
    }
  }

  private async ensureUniqueFolderName(
    manager: EntityManager,
    name: I18nString,
    excludeId?: string,
  ): Promise<void> {
    const query = manager
      .createQueryBuilder(FolderEntity, 'folder')
      .select('folder.id', 'id')
      .where('folder.isSystem = true')
      .andWhere(
        `(LOWER(folder.name->>'en') = LOWER(:en) OR LOWER(folder.name->>'vi') = LOWER(:vi))`,
        { en: name[Locale.EN] ?? '', vi: name[Locale.VI] ?? '' },
      );
    if (excludeId) {
      query.andWhere('folder.id != :excludeId', { excludeId });
    }
    if (await query.getRawOne()) {
      throw new AppException(VocabEx.FolderNameTaken);
    }
  }

  private async ensureUniqueTopicName(
    manager: EntityManager,
    folderId: string,
    name: I18nString,
    excludeId?: string,
  ): Promise<void> {
    const query = manager
      .createQueryBuilder(TopicEntity, 'topic')
      .select('topic.id', 'id')
      .where('topic.folderId = :folderId', { folderId })
      .andWhere(
        `(LOWER(topic.name->>'en') = LOWER(:en) OR LOWER(topic.name->>'vi') = LOWER(:vi))`,
        { en: name[Locale.EN] ?? '', vi: name[Locale.VI] ?? '' },
      );
    if (excludeId) {
      query.andWhere('topic.id != :excludeId', { excludeId });
    }
    if (await query.getRawOne()) {
      throw new AppException(VocabEx.TopicNameTaken);
    }
  }

  private async selectWords(
    manager: EntityManager,
    selection: WordSelection,
  ): Promise<{ id: string; term: string }[]> {
    const query = manager.createQueryBuilder(WordEntity, 'word');
    if ('ids' in selection) {
      query.where('word.id = ANY(:ids)', { ids: selection.ids });
    } else {
      filterAdminWords(query, selection.filter);
    }
    const words = await query
      .select('word.id', 'id')
      .addSelect('word.term', 'term')
      .orderBy('word.id', 'ASC')
      .limit(MAX_SELECTED_WORDS + 1)
      .getRawMany<{ id: string; term: string }>();

    if (words.length > MAX_SELECTED_WORDS) {
      throw new AppException(AdminEx.SelectionTooLarge);
    }
    const expectedTotal =
      'ids' in selection ? selection.ids.length : selection.expectedTotal;
    if (words.length !== expectedTotal) {
      throw new AppException(AdminEx.SelectionChanged);
    }
    return words;
  }

  private async exclude(
    manager: EntityManager,
    kind: SeedExclusionKind,
    keys: string[],
  ): Promise<void> {
    if (keys.length === 0) return;
    await manager
      .createQueryBuilder()
      .insert()
      .into(SeedExclusionEntity)
      .values(keys.map((key) => ({ kind, key })))
      .orIgnore()
      .execute();
  }
}
