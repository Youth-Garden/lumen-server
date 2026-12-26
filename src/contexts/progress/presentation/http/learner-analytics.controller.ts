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
import { LearnerAnalyticsDto } from '../../application/dtos/learner-analytics.dto';
import { GetLearnerAnalyticsQuery } from '../../application/queries/get-learner-analytics.query';
import { LearnerAnalyticsResponseDto } from '../../application/responses/learner-analytics.response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/analytics')
export class LearnerAnalyticsController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get('learners')
  @RequirePermissions(Permission.ANALYTICS_READ)
  @ApiOperation({ summary: 'Summarize learner sign-ups and study activity' })
  @ApiResponse({ status: 200, type: LearnerAnalyticsResponseDto })
  getLearners(
    @Query() { days }: LearnerAnalyticsDto,
  ): Promise<LearnerAnalyticsResponseDto> {
    return this.queryBus.execute<
      GetLearnerAnalyticsQuery,
      LearnerAnalyticsResponseDto
    >(new GetLearnerAnalyticsQuery(days));
  }
}
