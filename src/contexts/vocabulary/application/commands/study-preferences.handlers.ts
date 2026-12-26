import { Inject } from '@nestjs/common';
import {
  CommandHandler,
  ICommandHandler,
  IQueryHandler,
  QueryHandler,
} from '@nestjs/cqrs';
import { computeOnboardingReviewsPerDay } from '../../domain/study-preferences';
import type { CefrLevel } from '../../domain/types/cefr-level';
import {
  type IStudyPreferencesRepository,
  STUDY_PREFERENCES_REPOSITORY,
} from '../ports/study-preferences.repository';
import {
  SavedStudyPreferencesResponseDto,
  StudyPreferencesResponseDto,
  StudySuggestionDto,
} from '../responses/study-preferences.response.dto';

export class GetStudyPreferencesQuery {
  constructor(public readonly userId: string) {}
}

export class UpdateStudyPreferencesCommand {
  constructor(
    public readonly userId: string,
    public readonly level: CefrLevel | null,
    public readonly currentFolderId: string | null,
  ) {}
}

export class GetStudySuggestionsQuery {
  constructor(public readonly level?: CefrLevel) {}
}

export class CompleteOnboardingCommand {
  constructor(
    public readonly userId: string,
    public readonly level: CefrLevel | null,
    public readonly folderId: string | null,
    public readonly newPerDay: number,
    public readonly dailyGoalMinutes: number,
  ) {}
}

@QueryHandler(GetStudyPreferencesQuery)
export class GetStudyPreferencesHandler implements IQueryHandler<
  GetStudyPreferencesQuery,
  StudyPreferencesResponseDto
> {
  constructor(
    @Inject(STUDY_PREFERENCES_REPOSITORY)
    private readonly preferences: IStudyPreferencesRepository,
  ) {}

  execute({
    userId,
  }: GetStudyPreferencesQuery): Promise<StudyPreferencesResponseDto> {
    return this.preferences.findByUserId(userId);
  }
}

@CommandHandler(UpdateStudyPreferencesCommand)
export class UpdateStudyPreferencesHandler implements ICommandHandler<
  UpdateStudyPreferencesCommand,
  SavedStudyPreferencesResponseDto
> {
  constructor(
    @Inject(STUDY_PREFERENCES_REPOSITORY)
    private readonly preferences: IStudyPreferencesRepository,
  ) {}

  execute({
    userId,
    level,
    currentFolderId,
  }: UpdateStudyPreferencesCommand): Promise<SavedStudyPreferencesResponseDto> {
    return this.preferences.savePreferences(userId, level, currentFolderId);
  }
}

@QueryHandler(GetStudySuggestionsQuery)
export class GetStudySuggestionsHandler implements IQueryHandler<
  GetStudySuggestionsQuery,
  StudySuggestionDto[]
> {
  constructor(
    @Inject(STUDY_PREFERENCES_REPOSITORY)
    private readonly preferences: IStudyPreferencesRepository,
  ) {}

  execute({ level }: GetStudySuggestionsQuery): Promise<StudySuggestionDto[]> {
    return this.preferences.findSuggestions(level);
  }
}

@CommandHandler(CompleteOnboardingCommand)
export class CompleteOnboardingHandler implements ICommandHandler<
  CompleteOnboardingCommand,
  void
> {
  constructor(
    @Inject(STUDY_PREFERENCES_REPOSITORY)
    private readonly preferences: IStudyPreferencesRepository,
  ) {}

  execute({
    userId,
    level,
    folderId,
    newPerDay,
    dailyGoalMinutes,
  }: CompleteOnboardingCommand): Promise<void> {
    return this.preferences.completeOnboarding({
      userId,
      level,
      folderId,
      newPerDay,
      reviewsPerDay: computeOnboardingReviewsPerDay(newPerDay),
      dailyGoalMinutes,
    });
  }
}

export const STUDY_PREFERENCES_HANDLERS = [
  GetStudyPreferencesHandler,
  UpdateStudyPreferencesHandler,
  GetStudySuggestionsHandler,
  CompleteOnboardingHandler,
];
