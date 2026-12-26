import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import {
  CloseWordReportsCommand,
  ListAdminReportsQuery,
} from '../../application/commands/content-report.handlers';
import {
  CloseWordReportsDto,
  ListAdminReportsDto,
} from '../../application/dtos/content-report.dto';
import {
  AdminReportListResponseDto,
  CloseWordReportsResponseDto,
} from '../../application/responses/content-report.response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/vocabulary/reports')
export class AdminReportController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermissions(Permission.VOCABULARY_REVIEW)
  @ApiOperation({ summary: 'List word error reports grouped by word' })
  @ApiResponse({ status: 200, type: AdminReportListResponseDto })
  listReports(
    @Query() filter: ListAdminReportsDto,
  ): Promise<AdminReportListResponseDto> {
    return this.queryBus.execute<
      ListAdminReportsQuery,
      AdminReportListResponseDto
    >(new ListAdminReportsQuery(filter));
  }

  @Post('close')
  @RequirePermissions(Permission.VOCABULARY_REVIEW)
  @ApiOperation({ summary: 'Close open reports for a word up to seenLatestAt' })
  @ApiResponse({ status: 201, type: CloseWordReportsResponseDto })
  closeReports(
    @Body() dto: CloseWordReportsDto,
  ): Promise<CloseWordReportsResponseDto> {
    return this.commandBus.execute<
      CloseWordReportsCommand,
      CloseWordReportsResponseDto
    >(
      new CloseWordReportsCommand(
        dto.wordId,
        dto.status,
        new Date(dto.seenLatestAt),
      ),
    );
  }
}
