import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type {
  CloseReportStatus,
  ContentReportReason,
  ContentReportStatus,
} from '../../domain/content-report';

export const CONTENT_REPORT_REPOSITORY = Symbol('CONTENT_REPORT_REPOSITORY');

export const ADMIN_REPORT_SORTS = [
  'count',
  '-count',
  'latestAt',
  '-latestAt',
] as const;
export type AdminReportSort = (typeof ADMIN_REPORT_SORTS)[number];

export interface AdminReportPageFilter {
  status: ContentReportStatus;
  reason?: ContentReportReason[];
  search?: string;
  sort: AdminReportSort;
  page: number;
  limit: number;
}

export interface ReportReasonCount {
  reason: ContentReportReason;
  count: number;
}

export interface AdminReportGroupItem {
  wordId: string;
  term: string;
  reasons: ReportReasonCount[];
  notes: string[];
  count: number;
  latestAt: Date;
}

export interface CreateContentReportInput {
  userId: string;
  wordId: string;
  reason: ContentReportReason;
  note: string | null;
  dayStart: Date;
  dayEnd: Date;
}

export interface IContentReportRepository {
  createReport(input: CreateContentReportInput): Promise<void>;
  findGroupedPage(
    filter: AdminReportPageFilter,
  ): Promise<PaginatedResult<AdminReportGroupItem>>;
  closeWordReports(
    wordId: string,
    status: CloseReportStatus,
    seenLatestAt: Date,
  ): Promise<number>;
}
