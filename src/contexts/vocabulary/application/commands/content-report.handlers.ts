import { Inject } from '@nestjs/common';
import {
  CommandHandler,
  ICommandHandler,
  IQueryHandler,
  QueryHandler,
} from '@nestjs/cqrs';
import { addDays, startOfDayInZone } from '../../../../shared/utils';
import type {
  CloseReportStatus,
  ContentReportReason,
} from '../../domain/content-report';
import {
  type AdminReportPageFilter,
  CONTENT_REPORT_REPOSITORY,
  type IContentReportRepository,
} from '../ports/content-report.repository';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../ports/learner-calendar';
import {
  AdminReportListResponseDto,
  CloseWordReportsResponseDto,
} from '../responses/content-report.response.dto';

export class CreateContentReportCommand {
  constructor(
    public readonly userId: string,
    public readonly wordId: string,
    public readonly reason: ContentReportReason,
    public readonly note: string | null,
  ) {}
}

export class ListAdminReportsQuery {
  constructor(public readonly filter: AdminReportPageFilter) {}
}

export class CloseWordReportsCommand {
  constructor(
    public readonly wordId: string,
    public readonly status: CloseReportStatus,
    public readonly seenLatestAt: Date,
  ) {}
}

@CommandHandler(CreateContentReportCommand)
export class CreateContentReportHandler implements ICommandHandler<
  CreateContentReportCommand,
  void
> {
  constructor(
    @Inject(CONTENT_REPORT_REPOSITORY)
    private readonly reports: IContentReportRepository,
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
  ) {}

  async execute({
    userId,
    wordId,
    reason,
    note,
  }: CreateContentReportCommand): Promise<void> {
    const calendar = await this.calendars.findByUserId(userId);
    const today = calendar.toLocalDate(new Date());
    const dayStart = startOfDayInZone(today, calendar.timeZone);
    const dayEnd = startOfDayInZone(addDays(today, 1), calendar.timeZone);
    await this.reports.createReport({
      userId,
      wordId,
      reason,
      note,
      dayStart,
      dayEnd,
    });
  }
}

@QueryHandler(ListAdminReportsQuery)
export class ListAdminReportsHandler implements IQueryHandler<
  ListAdminReportsQuery,
  AdminReportListResponseDto
> {
  constructor(
    @Inject(CONTENT_REPORT_REPOSITORY)
    private readonly reports: IContentReportRepository,
  ) {}

  async execute({
    filter,
  }: ListAdminReportsQuery): Promise<AdminReportListResponseDto> {
    const { items, total } = await this.reports.findGroupedPage(filter);
    return new AdminReportListResponseDto(
      items,
      total,
      filter.page,
      filter.limit,
    );
  }
}

@CommandHandler(CloseWordReportsCommand)
export class CloseWordReportsHandler implements ICommandHandler<
  CloseWordReportsCommand,
  CloseWordReportsResponseDto
> {
  constructor(
    @Inject(CONTENT_REPORT_REPOSITORY)
    private readonly reports: IContentReportRepository,
  ) {}

  async execute({
    wordId,
    status,
    seenLatestAt,
  }: CloseWordReportsCommand): Promise<CloseWordReportsResponseDto> {
    const changed = await this.reports.closeWordReports(
      wordId,
      status,
      seenLatestAt,
    );
    return { changed };
  }
}

export const CONTENT_REPORT_HANDLERS = [
  CreateContentReportHandler,
  ListAdminReportsHandler,
  CloseWordReportsHandler,
];
