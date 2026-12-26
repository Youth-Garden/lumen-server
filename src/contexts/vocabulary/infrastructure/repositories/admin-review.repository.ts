import { Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { AUDIT_LOG_WRITER } from '../../../../shared/application/ports/audit-log.writer';
import type {
  AuditEntry,
  IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import { TranslationStatus } from '../../../../shared/constants/enums';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import { RequestContext } from '../../../../shared/infrastructure/database/request-context';
import {
  type AdminContentSummary,
  type AdminReviewItem,
  type AdminReviewPageFilter,
  type IAdminReviewRepository,
  type ReviewChanges,
} from '../../application/ports/admin-review.repository';
import {
  MissingItem,
  NO_LEVEL,
} from '../../application/ports/admin-word.repository';
import { pickPronunciationFields } from '../../domain/definition-pronunciation';
import {
  ReviewItemType,
  type ReviewItemUpdate,
  type ReviewTargetItem,
} from '../../domain/review-content';
import { DefinitionEntity } from '../entities/definition.entity';
import { ExampleEntity } from '../entities/example.entity';
import { WordEntity } from '../entities/word.entity';
import { MISSING_CONDITIONS } from './admin-word-filter';

const toPattern = (search: string) =>
  `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;

const HAS_STATUS_SQL = (paramName: string) =>
  `(definition.translationStatus = :${paramName} OR EXISTS (
    SELECT 1 FROM vocab_examples example
    WHERE example."definitionId" = definition.id
      AND example."translationStatus" = :${paramName}
  ))`;

@Injectable()
export class AdminReviewRepository implements IAdminReviewRepository {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(AUDIT_LOG_WRITER) private readonly auditLog: IAuditLogWriter,
  ) {}

  async findReviewPage({
    status,
    level,
    folderId,
    search,
    page,
    limit,
  }: AdminReviewPageFilter): Promise<PaginatedResult<AdminReviewItem>> {
    const query = this.dataSource
      .createQueryBuilder(DefinitionEntity, 'definition')
      .innerJoin('definition.word', 'word')
      .where(HAS_STATUS_SQL('status'), { status });

    if (level?.length) {
      query.andWhere(
        `COALESCE(NULLIF(word.cefrLevel, ''), :noLevel) IN (:...level)`,
        { noLevel: NO_LEVEL, level },
      );
    }

    if (folderId) {
      query.andWhere(
        `word.id IN (
          SELECT card."wordId" FROM vocab_flashcards card
          JOIN vocab_folders folder ON folder.id = card."folderId"
          WHERE folder."isSystem" = true AND card."folderId" = :folderId
        )`,
        { folderId },
      );
    }

    if (search) {
      query.andWhere(
        `(word.term ILIKE :pattern OR definition.definition->>'vi' ILIKE :pattern)`,
        { pattern: toPattern(search) },
      );
    }

    const total = await query.clone().getCount();
    const idRows = await query
      .select('definition.id', 'id')
      .orderBy('word.frequencyRank', 'ASC', 'NULLS LAST')
      .addOrderBy('LOWER(word.term)', 'ASC')
      .addOrderBy('definition.orderIndex', 'ASC')
      .addOrderBy('definition.id', 'ASC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<{ id: string }>();

    if (idRows.length === 0) {
      return { items: [], total };
    }

    const definitions = await this.dataSource
      .getRepository(DefinitionEntity)
      .find({
        where: { id: In(idRows.map(({ id }) => id)) },
        relations: { word: true, examples: true },
      });

    const byId = new Map(definitions.map((def) => [def.id, def]));
    const items: AdminReviewItem[] = idRows
      .map(({ id }) => byId.get(id))
      .filter((def): def is DefinitionEntity => Boolean(def))
      .map((def) => ({
        definitionId: def.id,
        word: {
          id: def.word.id,
          term: def.word.term,
          phoneticUs: def.word.phoneticUs,
          phoneticUk: def.word.phoneticUk,
          cefrLevel: def.word.cefrLevel,
        },
        partOfSpeech: def.partOfSpeech,
        definition: def.definition,
        pronunciation:
          def.pronunciation && pickPronunciationFields(def.pronunciation),
        source: def.source,
        translationStatus: def.translationStatus,
        reviewReason: def.reviewReason,
        examples: [...def.examples]
          .sort(
            (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
          )
          .map((example) => ({
            id: example.id,
            sentence: example.sentence,
            source: example.source,
            translationStatus: example.translationStatus,
            reviewReason: example.reviewReason,
          })),
      }));

    return { items, total };
  }

  async getContentSummary(): Promise<AdminContentSummary> {
    const [wordSummary, reviewSummary] = await Promise.all([
      this.dataSource
        .createQueryBuilder(WordEntity, 'word')
        .leftJoin(
          `(SELECT definition."wordId", COUNT(example.id)::int AS "exampleCount"
            FROM vocab_definitions definition
            LEFT JOIN vocab_examples example ON example."definitionId" = definition.id
            GROUP BY definition."wordId")`,
          'content',
          'content."wordId" = word.id',
        )
        .select('COUNT(word.id)::int', 'words')
        .addSelect(
          `COUNT(CASE WHEN ${MISSING_CONDITIONS[MissingItem.IPA]} THEN 1 END)::int`,
          'ipa',
        )
        .addSelect(
          `COUNT(CASE WHEN ${MISSING_CONDITIONS[MissingItem.AUDIO]} THEN 1 END)::int`,
          'audio',
        )
        .addSelect(
          `COUNT(CASE WHEN ${MISSING_CONDITIONS[MissingItem.IMAGE]} THEN 1 END)::int`,
          'image',
        )
        .addSelect(
          `COUNT(CASE WHEN ${MISSING_CONDITIONS[MissingItem.EXAMPLE]} THEN 1 END)::int`,
          'example',
        )
        .getRawOne<{
          words: number;
          ipa: number;
          audio: number;
          image: number;
          example: number;
        }>(),
      this.dataSource
        .createQueryBuilder(DefinitionEntity, 'definition')
        .select(
          `COUNT(CASE WHEN ${HAS_STATUS_SQL('waiting')} THEN 1 END)::int`,
          'waiting',
        )
        .addSelect(
          `COUNT(CASE WHEN ${HAS_STATUS_SQL('rejected')} THEN 1 END)::int`,
          'rejected',
        )
        .setParameters({
          waiting: TranslationStatus.AI_UNREVIEWED,
          rejected: TranslationStatus.AI_REJECTED,
        })
        .getRawOne<{ waiting: number; rejected: number }>(),
    ]);

    return {
      words: wordSummary?.words ?? 0,
      waiting: reviewSummary?.waiting ?? 0,
      rejected: reviewSummary?.rejected ?? 0,
      missing: {
        ipa: wordSummary?.ipa ?? 0,
        audio: wordSummary?.audio ?? 0,
        image: wordSummary?.image ?? 0,
        example: wordSummary?.example ?? 0,
      },
    };
  }

  change<T>(work: (changes: ReviewChanges) => Promise<T>): Promise<T> {
    return this.dataSource.transaction((manager) =>
      work(new TransactionalReviewChanges(manager, this.auditLog)),
    );
  }
}

class TransactionalReviewChanges implements ReviewChanges {
  constructor(
    private readonly manager: EntityManager,
    private readonly auditLog: IAuditLogWriter,
  ) {}

  async findTargets(
    items: { type: ReviewItemType; id: string }[],
  ): Promise<Map<string, ReviewTargetItem>> {
    const defIds = items
      .filter(({ type }) => type === ReviewItemType.DEFINITION)
      .map(({ id }) => id);
    const exIds = items
      .filter(({ type }) => type === ReviewItemType.EXAMPLE)
      .map(({ id }) => id);

    const [definitions, examples] = await Promise.all([
      defIds.length > 0
        ? this.manager
            .createQueryBuilder(DefinitionEntity, 'definition')
            .innerJoinAndSelect('definition.word', 'word')
            .where('definition.id = ANY(:defIds)', { defIds })
            .orderBy('definition.id', 'ASC')
            .setLock('pessimistic_write', undefined, ['definition'])
            .getMany()
        : Promise.resolve([]),
      exIds.length > 0
        ? this.manager
            .createQueryBuilder(ExampleEntity, 'example')
            .innerJoinAndSelect('example.definition', 'definition')
            .innerJoinAndSelect('definition.word', 'word')
            .where('example.id = ANY(:exIds)', { exIds })
            .orderBy('example.id', 'ASC')
            .setLock('pessimistic_write', undefined, ['example'])
            .getMany()
        : Promise.resolve([]),
    ]);

    const map = new Map<string, ReviewTargetItem>();
    for (const def of definitions) {
      map.set(`${ReviewItemType.DEFINITION}:${def.id}`, {
        type: ReviewItemType.DEFINITION,
        id: def.id,
        wordId: def.wordId,
        wordTerm: def.word.term,
        text: def.definition,
        translationStatus: def.translationStatus,
        reviewReason: def.reviewReason,
      });
    }
    for (const ex of examples) {
      map.set(`${ReviewItemType.EXAMPLE}:${ex.id}`, {
        type: ReviewItemType.EXAMPLE,
        id: ex.id,
        wordId: ex.definition.wordId,
        wordTerm: ex.definition.word.term,
        text: ex.sentence,
        translationStatus: ex.translationStatus,
        reviewReason: ex.reviewReason,
      });
    }
    return map;
  }

  async applyUpdates(
    updates: ReviewItemUpdate[],
    audit: AuditEntry[],
  ): Promise<void> {
    if (updates.length === 0) return;

    const userId = RequestContext.getUserId();
    const touchedWordIds = [...new Set(updates.map(({ wordId }) => wordId))];

    for (const update of updates) {
      if (update.type === ReviewItemType.DEFINITION) {
        await this.manager.update(
          DefinitionEntity,
          { id: update.id },
          {
            definition: update.after.text,
            translationStatus: update.after.translationStatus,
            reviewReason: update.after.reviewReason,
            updatedBy: userId,
          },
        );
      } else {
        await this.manager.update(
          ExampleEntity,
          { id: update.id },
          {
            sentence: update.after.text,
            translationStatus: update.after.translationStatus,
            reviewReason: update.after.reviewReason,
            updatedBy: userId,
          },
        );
      }
    }

    await this.manager
      .createQueryBuilder()
      .update(WordEntity)
      .set({
        version: () => 'version + 1',
        updatedBy: userId,
      })
      .where('id = ANY(:wordIds)', { wordIds: touchedWordIds })
      .execute();

    await this.auditLog.write(this.manager, ...audit);
  }
}
