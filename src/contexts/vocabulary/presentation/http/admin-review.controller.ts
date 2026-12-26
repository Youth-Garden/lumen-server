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
import { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import { SubmitReviewsCommand } from '../../application/commands/submit-reviews.command';
import {
  ListAdminReviewsDto,
  SubmitReviewsDto,
} from '../../application/dtos/admin-review.dto';
import { GetContentSummaryQuery } from '../../application/queries/get-content-summary.query';
import { ListAdminReviewsQuery } from '../../application/queries/list-admin-reviews.query';
import {
  AdminContentSummaryResponseDto,
  AdminReviewListResponseDto,
} from '../../application/responses/admin-review.response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/vocabulary')
export class AdminReviewController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('reviews')
  @RequirePermissions(Permission.VOCABULARY_REVIEW)
  @ApiOperation({ summary: 'List definitions waiting for translation review' })
  @ApiResponse({ status: 200, type: AdminReviewListResponseDto })
  listReviews(
    @Query() filter: ListAdminReviewsDto,
  ): Promise<AdminReviewListResponseDto> {
    return this.queryBus.execute<
      ListAdminReviewsQuery,
      AdminReviewListResponseDto
    >(new ListAdminReviewsQuery(filter));
  }

  @Post('reviews')
  @RequirePermissions(Permission.VOCABULARY_REVIEW)
  @ApiOperation({ summary: 'Approve, reject, or reopen AI translations' })
  @ApiResponse({ status: 201, type: BulkResultResponseDto })
  submitReviews(
    @Body() input: SubmitReviewsDto,
  ): Promise<BulkResultResponseDto> {
    return this.commandBus.execute<SubmitReviewsCommand, BulkResultResponseDto>(
      new SubmitReviewsCommand(input),
    );
  }

  @Get('summary')
  @RequirePermissions(Permission.VOCABULARY_READ)
  @ApiOperation({ summary: 'Get vocabulary content curation summary' })
  @ApiResponse({ status: 200, type: AdminContentSummaryResponseDto })
  getSummary(): Promise<AdminContentSummaryResponseDto> {
    return this.queryBus.execute<
      GetContentSummaryQuery,
      AdminContentSummaryResponseDto
    >(new GetContentSummaryQuery());
  }
}
