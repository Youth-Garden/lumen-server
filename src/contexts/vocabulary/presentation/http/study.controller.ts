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
import {
  CompleteOnboardingCommand,
  GetStudyPreferencesQuery,
  GetStudySuggestionsQuery,
  UpdateStudyPreferencesCommand,
} from '../../application/commands/study-preferences.handlers';
import { UpdateStudySettingsCommand } from '../../application/commands/update-study-settings.command';
import {
  RecordReviewsDto,
  toReviewInput,
} from '../../application/dtos/record-reviews.dto';
import {
  CompleteOnboardingDto,
  ListStudySuggestionsDto,
  UpdateStudyPreferencesDto,
} from '../../application/dtos/study-preferences.dto';
import { StudyQueueDto } from '../../application/dtos/study-queue.dto';
import { StudySettingsDto } from '../../application/dtos/study-settings.dto';
import { GetStudyForecastQuery } from '../../application/queries/get-study-forecast.query';
import { GetStudyQueueQuery } from '../../application/queries/get-study-queue.query';
import { GetStudySettingsQuery } from '../../application/queries/get-study-settings.query';
import { ForecastDayDto } from '../../application/responses/study-forecast.response.dto';
import {
  SavedStudyPreferencesResponseDto,
  StudyPreferencesResponseDto,
  StudySuggestionDto,
} from '../../application/responses/study-preferences.response.dto';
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

  @Get('preferences')
  @SignedIn()
  @ApiOperation({
    summary: 'Get study level, current folder, and onboarding state',
  })
  @ApiResponse({ status: 200, type: StudyPreferencesResponseDto })
  getPreferences(
    @CurrentUser() userId: string,
  ): Promise<StudyPreferencesResponseDto> {
    return this.queryBus.execute<
      GetStudyPreferencesQuery,
      StudyPreferencesResponseDto
    >(new GetStudyPreferencesQuery(userId));
  }

  @Put('preferences')
  @SignedIn()
  @ApiOperation({ summary: 'Update study level and current folder' })
  @ApiResponse({ status: 200, type: SavedStudyPreferencesResponseDto })
  updatePreferences(
    @CurrentUser() userId: string,
    @Body() { level, currentFolderId }: UpdateStudyPreferencesDto,
  ): Promise<SavedStudyPreferencesResponseDto> {
    return this.commandBus.execute<
      UpdateStudyPreferencesCommand,
      SavedStudyPreferencesResponseDto
    >(new UpdateStudyPreferencesCommand(userId, level, currentFolderId));
  }

  @Get('suggestions')
  @SignedIn()
  @ApiOperation({ summary: 'Suggest up to 3 system folders for a CEFR level' })
  @ApiResponse({ status: 200, type: [StudySuggestionDto] })
  getSuggestions(
    @Query() { level }: ListStudySuggestionsDto,
  ): Promise<StudySuggestionDto[]> {
    return this.queryBus.execute<
      GetStudySuggestionsQuery,
      StudySuggestionDto[]
    >(new GetStudySuggestionsQuery(level));
  }

  @Post('onboarding')
  @SignedIn()
  @ApiOperation({ summary: 'Complete initial onboarding choices' })
  @ApiResponse({ status: 201 })
  async completeOnboarding(
    @CurrentUser() userId: string,
    @Body()
    { level, folderId, newPerDay, dailyGoalMinutes }: CompleteOnboardingDto,
  ): Promise<void> {
    await this.commandBus.execute(
      new CompleteOnboardingCommand(
        userId,
        level,
        folderId,
        newPerDay,
        dailyGoalMinutes,
      ),
    );
  }
}
