import type { AuditActorType } from '../../../../shared/constants/enums';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';

export interface AuditLogFilter {
  actorId?: string;
  targetId?: string;
  batchId?: string;
  action?: string;
  targetType?: string;
  from?: Date;
  to?: Date;
  page: number;
  limit: number;
}

export interface AuditLogItem {
  id: string;
  createdAt: Date;
  actor: { type: AuditActorType; id: string | null; fullName: string | null };
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  batchId: string | null;
}

export interface IAuditLogRepository {
  findPage(filter: AuditLogFilter): Promise<PaginatedResult<AuditLogItem>>;
}

export const AUDIT_LOG_REPOSITORY = Symbol('AUDIT_LOG_REPOSITORY');
