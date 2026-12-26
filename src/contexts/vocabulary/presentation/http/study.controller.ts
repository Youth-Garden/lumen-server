import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { RecordReviewsCommand } from '../../application/commands/record-reviews.command';
import { ResetWordCommand } from '../../application/commands/reset-word.command';
import { UndoReviewCommand } from '../../application/commands/undo-review.command';
import { UpdateStudySettingsCommand } from '../../application/commands/update-study-settings.command';
import {
  RecordReviewsDto,
  toReviewInput,
} from '../../application/dtos/record-reviews.dto';
import { StudyQueueDto } from '../../application/dtos/study-queue.dto';
import { StudySettingsDto } from '../../application/dtos/study-settings.dto';
import { GetStudyForecastQuery } from '../../application/queries/get-study-forecast.query';
import { GetStudyQueueQuery } from '../../application/queries/get-study-queue.query';
import { GetStudySettingsQuery } from '../../application/queries/get-study-settings.query';
import { ForecastDayDto } from '../../application/responses/study-forecast.response.dto';
import { StudyQueueResponseDto } from '../../application/responses/study-queue.response.dto';
import {
  RecordReviewsResponseDto,
  ResetWordResponseDto,
  UndoReviewResponseDto,
} from '../../application/responses/study-review.response.dto';

@ApiTags('Study')
@Controller('vocabulary/study')
export class StudyController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('queue')
  @SignedIn()
  @ApiOperation({ summary: 'List the words to study now' })
  @ApiResponse({ status: 200, type: StudyQueueResponseDto })
  @ApiResponse({ status: 404, description: 'Folder not found.' })
  getQueue(
    @CurrentUser() userId: string,
    @Query()
    {
      folderId,
      topic,
      mode,
      limit,
      newLimit,
      ignoreDailyLimits,
    }: StudyQueueDto,
  ): Promise<StudyQueueResponseDto> {
    return this.queryBus.execute<GetStudyQueueQuery, StudyQueueResponseDto>(
      new GetStudyQueueQuery(
        { userId, folderId, topic },
        mode,
        limit,
        newLimit,
        ignoreDailyLimits,
      ),
    );
  }

  @Get('forecast')
  @SignedIn()
  @ApiOperation({ summary: 'Count the words to review in the next 7 days' })
  @ApiResponse({ status: 200, type: [ForecastDayDto] })
  getForecast(@CurrentUser() userId: string): Promise<ForecastDayDto[]> {
    return this.queryBus.execute<GetStudyForecastQuery, ForecastDayDto[]>(
      new GetStudyForecastQuery(userId),
    );
  }

  @Post('reviews')
  @HttpCode(HttpStatus.OK)
  @SignedIn()
  @ApiOperation({
    summary: 'Record reviews',
    description: 'Sending a review again is safe: its id counts once.',
  })
  @ApiResponse({ status: 200, type: RecordReviewsResponseDto })
  recordReviews(
    @CurrentUser() userId: string,
    @Body() { sentAt, reviews }: RecordReviewsDto,
  ): Promise<RecordReviewsResponseDto> {
    return this.commandBus.execute<
      RecordReviewsCommand,
      RecordReviewsResponseDto
    >(
      new RecordReviewsCommand(
        userId,
        new Date(sentAt),
        reviews.map(toReviewInput),
      ),
    );
  }

  @Post('reviews/:id/undo')
  @HttpCode(HttpStatus.OK)
  @SignedIn()
  @ApiOperation({ summary: 'Undo the latest review of a word' })
  @ApiResponse({ status: 200, type: UndoReviewResponseDto })
  @ApiResponse({ status: 404, description: 'Review not found.' })
  @ApiResponse({ status: 409, description: 'Review can no longer be undone.' })
  undoReview(
    @CurrentUser() userId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<UndoReviewResponseDto> {
    return this.commandBus.execute<UndoReviewCommand, UndoReviewResponseDto>(
      new UndoReviewCommand(userId, id.toLowerCase()),
    );
  }

  @Post('words/:wordId/reset')
  @HttpCode(HttpStatus.OK)
  @SignedIn()
  @ApiOperation({ summary: 'Make a word new again' })
  @ApiResponse({ status: 200, type: ResetWordResponseDto })
  @ApiResponse({ status: 404, description: 'Word not found.' })
  resetWord(
    @CurrentUser() userId: string,
    @Param('wordId', createUuidParamPipe('wordId')) wordId: string,
  ): Promise<ResetWordResponseDto> {
    return this.commandBus.execute<ResetWordCommand, ResetWordResponseDto>(
      new ResetWordCommand(userId, wordId.toLowerCase()),
    );
  }

  @Get('settings')
  @SignedIn()
  @ApiOperation({ summary: 'Get the daily limits' })
  @ApiResponse({ status: 200, type: StudySettingsDto })
  getSettings(@CurrentUser() userId: string): Promise<StudySettingsDto> {
    return this.queryBus.execute<GetStudySettingsQuery, StudySettingsDto>(
      new GetStudySettingsQuery(userId),
    );
  }

  @Put('settings')
  @SignedIn()
  @ApiOperation({ summary: 'Change the daily limits' })
  @ApiResponse({ status: 200, type: StudySettingsDto })
  updateSettings(
    @CurrentUser() userId: string,
    @Body() settings: StudySettingsDto,
  ): Promise<StudySettingsDto> {
    return this.commandBus.execute<
      UpdateStudySettingsCommand,
      StudySettingsDto
    >(new UpdateStudySettingsCommand(userId, settings));
  }
}
