import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AUDIT_LOG_REPOSITORY } from '../ports/audit-log.repository';
import type { IAuditLogRepository } from '../ports/audit-log.repository';
import { AuditLogListResponseDto } from '../responses/audit-log.response.dto';
import { ListAuditLogsQuery } from './list-audit-logs.query';

@QueryHandler(ListAuditLogsQuery)
export class ListAuditLogsHandler implements IQueryHandler<
  ListAuditLogsQuery,
  AuditLogListResponseDto
> {
  constructor(
    @Inject(AUDIT_LOG_REPOSITORY)
    private readonly auditLogRepository: IAuditLogRepository,
  ) {}

  async execute({
    filter,
  }: ListAuditLogsQuery): Promise<AuditLogListResponseDto> {
    const { items, total } = await this.auditLogRepository.findPage(filter);
    return new AuditLogListResponseDto(items, total, filter.page, filter.limit);
  }
}
