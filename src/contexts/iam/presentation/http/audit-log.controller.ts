import { Controller, Get, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { ListAuditLogsDto } from '../../application/dtos/list-audit-logs.dto';
import { ListAuditLogsQuery } from '../../application/queries/list-audit-logs.query';
import { AuditLogListResponseDto } from '../../application/responses/audit-log.response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/audit-logs')
export class AuditLogController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @RequirePermissions(Permission.AUDIT_READ)
  @ApiOperation({ summary: 'List what staff changed, newest first' })
  @ApiResponse({ status: 200, type: AuditLogListResponseDto })
  async list(
    @Query() filter: ListAuditLogsDto,
  ): Promise<AuditLogListResponseDto> {
    return this.queryBus.execute<ListAuditLogsQuery, AuditLogListResponseDto>(
      new ListAuditLogsQuery(filter),
    );
  }
}
