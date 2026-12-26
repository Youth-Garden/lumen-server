import { Inject, Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import {
  AUDIT_LOG_WRITER,
  AuditTargetType,
  type IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import { RequestContext } from '../../../../shared/infrastructure/database/request-context';
import {
  type AdminReportGroupItem,
  type AdminReportPageFilter,
  type CreateContentReportInput,
  type IContentReportRepository,
} from '../../application/ports/content-report.repository';
import {
  buildReportClosedNotification,
  CloseReportStatus,
  type ContentReportReason,
  ContentReportStatus,
  MAX_DAILY_REPORTS,
  MAX_REPORT_NOTES,
} from '../../domain/content-report';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { ContentReportEntity } from '../entities/content-report.entity';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { WordEntity } from '../entities/word.entity';
import { visibleFolderCondition } from './folder-visibility';

const toPattern = (search: string) =>
  `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;

@Injectable()
export class ContentReportRepository implements IContentReportRepository {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(AUDIT_LOG_WRITER) private readonly auditLog: IAuditLogWriter,
  ) {}

  async createReport({
    userId,
    wordId,
    reason,
    note,
    dayStart,
    dayEnd,
  }: CreateContentReportInput): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const visible = await manager
        .createQueryBuilder(FlashcardEntity, 'card')
        .innerJoin('card.folder', 'folder')
        .select('1', 'ok')
        .where('card.wordId = :wordId', { wordId })
        .andWhere(visibleFolderCondition('folder'), { userId })
        .limit(1)
        .getRawOne<{ ok: number }>();
      if (!visible) {
        throw new AppException(VocabEx.WordNotFound);
      }

      const existingOpen = await manager
        .getRepository(ContentReportEntity)
        .existsBy({
          userId,
          wordId,
          reason,
          status: ContentReportStatus.OPEN,
        });
      if (existingOpen) return;

      const todayCountRow = await manager
        .createQueryBuilder(ContentReportEntity, 'report')
        .select('COUNT(*)::int', 'count')
        .where('report.userId = :userId', { userId })
        .andWhere('report.created_at >= :dayStart', { dayStart })
        .andWhere('report.created_at < :dayEnd', { dayEnd })
        .getRawOne<{ count: number }>();

      if ((todayCountRow?.count ?? 0) >= MAX_DAILY_REPORTS) {
        throw new AppException(VocabEx.ReportDailyLimit);
      }

      await manager
        .createQueryBuilder()
        .insert()
        .into(ContentReportEntity)
        .values({
          userId,
          wordId,
          reason,
          note,
          status: ContentReportStatus.OPEN,
          createdBy: userId,
          updatedBy: userId,
        })
        .orIgnore()
        .execute();
    });
  }

  async findGroupedPage({
    status,
    reason,
    search,
    sort,
    page,
    limit,
  }: AdminReportPageFilter): Promise<PaginatedResult<AdminReportGroupItem>> {
    const base = this.dataSource
      .createQueryBuilder(ContentReportEntity, 'report')
      .innerJoin('report.word', 'word')
      .where('report.status = :status', { status });

    if (reason?.length) {
      base.andWhere('report.reason IN (:...reason)', { reason });
    }
    if (search) {
      base.andWhere('word.term ILIKE :pattern', { pattern: toPattern(search) });
    }

    const totalRow = await base
      .clone()
      .select('COUNT(DISTINCT report.wordId)::int', 'total')
      .getRawOne<{ total: number }>();
    const total = totalRow?.total ?? 0;
    if (total === 0) return { items: [], total: 0 };

    const sortExpr =
      sort === 'latestAt' || sort === '-latestAt'
        ? 'MAX(report.created_at)'
        : 'COUNT(report.id)';
    const sortDir = sort.startsWith('-') ? 'DESC' : 'ASC';

    const grouped = await base
      .clone()
      .select('report.wordId', 'wordId')
      .addSelect('word.term', 'term')
      .addSelect('COUNT(report.id)::int', 'count')
      .addSelect('MAX(report.created_at)', 'latestAt')
      .groupBy('report.wordId')
      .addGroupBy('word.term')
      .orderBy(sortExpr, sortDir)
      .addOrderBy('report.wordId', 'ASC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<{
        wordId: string;
        term: string;
        count: number;
        latestAt: Date;
      }>();

    const wordIds = grouped.map(({ wordId }) => wordId);
    const reports = await this.dataSource
      .getRepository(ContentReportEntity)
      .find({
        select: {
          wordId: true,
          reason: true,
          note: true,
          createdAt: true,
        },
        where: {
          wordId: In(wordIds),
          status,
          ...(reason?.length ? { reason: In(reason) } : {}),
        },
        order: { createdAt: 'DESC', id: 'DESC' },
      });

    const reasonsByWord = new Map<string, Map<ContentReportReason, number>>();
    const notesByWord = new Map<string, string[]>();

    for (const report of reports) {
      let reasonCounts = reasonsByWord.get(report.wordId);
      if (!reasonCounts) {
        reasonCounts = new Map();
        reasonsByWord.set(report.wordId, reasonCounts);
      }
      reasonCounts.set(
        report.reason,
        (reasonCounts.get(report.reason) ?? 0) + 1,
      );

      if (report.note) {
        const notes = notesByWord.get(report.wordId) ?? [];
        if (notes.length < MAX_REPORT_NOTES) {
          notes.push(report.note);
          notesByWord.set(report.wordId, notes);
        }
      }
    }

    const items: AdminReportGroupItem[] = grouped.map((row) => ({
      wordId: row.wordId,
      term: row.term,
      count: Number(row.count),
      latestAt: new Date(row.latestAt),
      reasons: [...(reasonsByWord.get(row.wordId)?.entries() ?? [])].map(
        ([r, count]) => ({ reason: r, count }),
      ),
      notes: notesByWord.get(row.wordId) ?? [],
    }));

    return { items, total };
  }

  async closeWordReports(
    wordId: string,
    status: CloseReportStatus,
    seenLatestAt: Date,
  ): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const word = await manager.findOne(WordEntity, {
        select: { id: true, term: true },
        where: { id: wordId },
      });
      if (!word) throw new AppException(VocabEx.WordNotFound);

      const openReports = await manager
        .createQueryBuilder(ContentReportEntity, 'report')
        .select(['report.id', 'report.userId'])
        .where('report.wordId = :wordId', { wordId })
        .andWhere('report.status = :open', { open: ContentReportStatus.OPEN })
        .andWhere('report.created_at <= :seenLatestAt', { seenLatestAt })
        .setLock('pessimistic_write')
        .getMany();

      if (openReports.length === 0) return 0;

      const actorId = RequestContext.getUserId();
      const now = new Date();
      const targetStatus =
        status === CloseReportStatus.FIXED
          ? ContentReportStatus.FIXED
          : ContentReportStatus.REJECTED;
      await manager.update(
        ContentReportEntity,
        { id: In(openReports.map(({ id }) => id)) },
        {
          status: targetStatus,
          closedAt: now,
          closedBy: actorId,
          updatedBy: actorId,
        },
      );

      await this.auditLog.write(manager, {
        action: Permission.VOCABULARY_REVIEW,
        targetType: AuditTargetType.WORD,
        targetId: word.id,
        targetLabel: word.term,
        before: { openReports: openReports.length },
        after: { status, closedReports: openReports.length },
      });

      const reporterIds = [
        ...new Set(
          openReports
            .map(({ userId }) => userId)
            .filter((id): id is string => Boolean(id)),
        ),
      ];
      if (reporterIds.length > 0) {
        const { title, description } = buildReportClosedNotification(
          word.term,
          status,
        );
        for (const userId of reporterIds) {
          await manager.query(
            `INSERT INTO "notifications" ("userId", "title", "description", "isRead") VALUES ($1, $2, $3, false)`,
            [userId, title, description],
          );
        }
      }

      return openReports.length;
    });
  }
}
