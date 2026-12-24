import type { AuditLogFilter } from '../ports/audit-log.repository';

export class ListAuditLogsQuery {
  constructor(public readonly filter: AuditLogFilter) {}
}
