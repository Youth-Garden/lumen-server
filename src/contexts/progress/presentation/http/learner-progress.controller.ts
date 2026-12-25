import { Controller, Get, Param } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { GetLearnerProgressQuery } from '../../application/queries/get-learner-progress.query';
import { LearnerProgressResponseDto } from '../../application/responses/learner-progress.response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/users/:id/progress')
export class LearnerProgressController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @RequirePermissions(Permission.USER_READ_PROGRESS)
  @ApiOperation({ summary: 'Summarize how one person studies' })
  @ApiResponse({ status: 200, type: LearnerProgressResponseDto })
  @ApiResponse({ status: 404, description: 'There is no such person.' })
  async get(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<LearnerProgressResponseDto> {
    return this.queryBus.execute<
      GetLearnerProgressQuery,
      LearnerProgressResponseDto
    >(new GetLearnerProgressQuery(id));
  }
}
