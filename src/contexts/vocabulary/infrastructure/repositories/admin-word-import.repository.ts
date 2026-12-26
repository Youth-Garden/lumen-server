import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, In } from 'typeorm';
import {
  AUDIT_LOG_WRITER,
  AuditTargetType,
  type AuditEntry,
  type IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import {
  Permission,
  TranslationStatus,
} from '../../../../shared/constants/enums';
import {
  AppException,
  invalidField,
} from '../../../../shared/domain/exceptions';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { RequestContext } from '../../../../shared/infrastructure/database/request-context';
import type { AdminWordFilter } from '../../application/ports/admin-word.repository';
import {
  type CommitWordImportInput,
  type IAdminWordImportRepository,
} from '../../application/ports/admin-word-import.repository';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  ImportTranslationOrigin,
  serializeWordsToCsv,
} from '../../domain/word-csv';
import { DefinitionEntity } from '../entities/definition.entity';
import { ExampleEntity } from '../entities/example.entity';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { FolderEntity } from '../entities/folder.entity';
import {
  SeedExclusionEntity,
  SeedExclusionKind,
} from '../entities/seed-exclusion.entity';
import { TopicEntity } from '../entities/topic.entity';
import { WordEntity } from '../entities/word.entity';
import {
  WordRelationEntity,
  WordRelationType,
} from '../entities/word-relation.entity';
import { filterAdminWords } from './admin-word-filter';
import { toWordContent } from './word-content.mapper';

const EXPORT_AUDIT_TARGET_ID = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class AdminWordImportRepository implements IAdminWordImportRepository {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(AUDIT_LOG_WRITER) private readonly auditLog: IAuditLogWriter,
  ) {}

  async findExistingTermsLower(): Promise<Set<string>> {
    const rows = await this.dataSource
      .createQueryBuilder(WordEntity, 'word')
      .select('LOWER(word.term)', 'term')
      .getRawMany<{ term: string }>();
    return new Set(rows.map(({ term }) => term));
  }

  async commitImport({
    words,
    translationOrigin,
    folderId,
    topicId,
  }: CommitWordImportInput): Promise<{ created: number; skipped: number }> {
    return this.dataSource.transaction(async (manager) => {
      if (folderId) {
        const folderExists = await manager
          .getRepository(FolderEntity)
          .existsBy({ id: folderId, isSystem: true });
        if (!folderExists) {
          throw new AppException(VocabEx.FolderNotFound);
        }
        if (topicId) {
          const topicExists = await manager
            .getRepository(TopicEntity)
            .existsBy({ id: topicId, folderId });
          if (!topicExists) {
            throw invalidField(
              'topic does not belong to this folder',
              'topicId',
            );
          }
        }
      }

      const existingRows = await manager
        .createQueryBuilder(WordEntity, 'word')
        .select('word.id', 'id')
        .addSelect('LOWER(word.term)', 'key')
        .getRawMany<{ id: string; key: string }>();
      const termToId = new Map(existingRows.map(({ key, id }) => [key, id]));

      const toCreate = words.filter(
        (word) => !termToId.has(word.term.toLowerCase()),
      );
      const skipped = words.length - toCreate.length;
      if (toCreate.length === 0) {
        return { created: 0, skipped };
      }

      const actorId = RequestContext.getUserId();
      const translationStatus =
        translationOrigin === ImportTranslationOrigin.HUMAN
          ? TranslationStatus.HUMAN_REVIEWED
          : TranslationStatus.AI_UNREVIEWED;

      const wordEntities: WordEntity[] = [];
      const definitionEntities: Partial<DefinitionEntity>[] = [];
      const exampleEntities: Partial<ExampleEntity>[] = [];
      const pendingRelations: {
        sourceWordId: string;
        definitionId: string;
        relationType: WordRelationType;
        targetTerm: string;
        displayOrder: number;
      }[] = [];

      for (const word of toCreate) {
        const wordId = randomUUID();
        termToId.set(word.term.toLowerCase(), wordId);
        wordEntities.push(
          manager.create(WordEntity, {
            id: wordId,
            term: word.term,
            phoneticUs: word.phoneticUs,
            phoneticUk: word.phoneticUk,
            cefrLevel: word.cefrLevel,
            createdBy: actorId,
            updatedBy: actorId,
          }),
        );

        word.definitions.forEach((def, defIndex) => {
          const definitionId = randomUUID();
          definitionEntities.push({
            id: definitionId,
            wordId,
            partOfSpeech: def.partOfSpeech,
            definition: { [Locale.EN]: def.en, [Locale.VI]: def.vi },
            translationStatus,
            orderIndex: defIndex,
            createdBy: actorId,
            updatedBy: actorId,
          });

          def.examples.forEach((ex, exIndex) => {
            exampleEntities.push({
              id: randomUUID(),
              definitionId,
              sentence: { [Locale.EN]: ex.en, [Locale.VI]: ex.vi },
              translationStatus,
              orderIndex: exIndex,
              createdBy: actorId,
              updatedBy: actorId,
            });
          });

          def.synonyms.forEach((syn, order) => {
            pendingRelations.push({
              sourceWordId: wordId,
              definitionId,
              relationType: WordRelationType.SYNONYM,
              targetTerm: syn,
              displayOrder: order,
            });
          });
          def.antonyms.forEach((ant, order) => {
            pendingRelations.push({
              sourceWordId: wordId,
              definitionId,
              relationType: WordRelationType.ANTONYM,
              targetTerm: ant,
              displayOrder: order,
            });
          });
        });
      }

      await manager.insert(WordEntity, wordEntities);
      if (definitionEntities.length > 0) {
        await manager.insert(DefinitionEntity, definitionEntities);
      }
      if (exampleEntities.length > 0) {
        await manager.insert(ExampleEntity, exampleEntities);
      }
      if (pendingRelations.length > 0) {
        await manager.insert(
          WordRelationEntity,
          pendingRelations.map((rel) => ({
            sourceWordId: rel.sourceWordId,
            definitionId: rel.definitionId,
            relationType: rel.relationType,
            targetWordId: termToId.get(rel.targetTerm.toLowerCase()) ?? null,
            targetTerm: rel.targetTerm,
            displayOrder: rel.displayOrder,
          })),
        );
      }

      await manager.delete(SeedExclusionEntity, {
        kind: SeedExclusionKind.WORD,
        key: In(toCreate.map(({ term }) => term.toLowerCase())),
      });

      if (folderId) {
        await manager.insert(
          FlashcardEntity,
          wordEntities.map(({ id }) => ({
            folderId,
            wordId: id,
            topicId: topicId ?? null,
            createdBy: actorId,
            updatedBy: actorId,
          })),
        );
      }

      const batchId = randomUUID();
      const auditEntries: AuditEntry[] = wordEntities.map((word) => ({
        action: Permission.VOCABULARY_IMPORT,
        targetType: AuditTargetType.WORD,
        targetId: word.id,
        targetLabel: word.term,
        before: null,
        after: {
          term: word.term,
          cefrLevel: word.cefrLevel,
          translationOrigin,
          folderId: folderId ?? null,
        },
        batchId,
      }));
      await this.auditLog.write(manager, ...auditEntries);

      return { created: toCreate.length, skipped };
    });
  }

  async exportCsv(filter: AdminWordFilter): Promise<string> {
    const idRows = await filterAdminWords(
      this.dataSource.createQueryBuilder(WordEntity, 'word'),
      filter,
    )
      .select('word.id', 'id')
      .orderBy('LOWER(word.term)', 'ASC')
      .addOrderBy('word.id', 'ASC')
      .getRawMany<{ id: string }>();

    const wordIds = idRows.map(({ id }) => id);
    const words =
      wordIds.length === 0
        ? []
        : await this.dataSource.getRepository(WordEntity).find({
            where: { id: In(wordIds) },
            relations: { definitions: { examples: true, relations: true } },
          });

    const byId = new Map(words.map((word) => [word.id, toWordContent(word)]));
    const ordered = wordIds
      .map((id) => byId.get(id))
      .filter((word): word is NonNullable<typeof word> => Boolean(word));

    await this.auditLog.write(this.dataSource.manager, {
      action: Permission.VOCABULARY_EXPORT,
      targetType: AuditTargetType.WORD,
      targetId: EXPORT_AUDIT_TARGET_ID,
      targetLabel: 'export',
      before: null,
      after: { filter, count: ordered.length },
    });

    return serializeWordsToCsv(ordered);
  }
}
