import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  DEFAULT_STUDY_SETTINGS,
  type StudySettings,
} from '../../domain/memory/study-settings';
import {
  type IStudySettingsRepository,
  STUDY_SETTINGS_REPOSITORY,
} from '../../domain/repositories/study-settings.repository.interface';
import { GetStudySettingsQuery } from './get-study-settings.query';

@QueryHandler(GetStudySettingsQuery)
export class GetStudySettingsHandler implements IQueryHandler<
  GetStudySettingsQuery,
  StudySettings
> {
  constructor(
    @Inject(STUDY_SETTINGS_REPOSITORY)
    private readonly settingsRepo: IStudySettingsRepository,
  ) {}

  async execute({ userId }: GetStudySettingsQuery): Promise<StudySettings> {
    return (
      (await this.settingsRepo.findByUserId(userId)) ?? DEFAULT_STUDY_SETTINGS
    );
  }
}
