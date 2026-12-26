import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import type { StudySettings } from '../../domain/memory/study-settings';
import {
  type IStudySettingsRepository,
  STUDY_SETTINGS_REPOSITORY,
} from '../../domain/repositories/study-settings.repository.interface';
import { UpdateStudySettingsCommand } from './update-study-settings.command';

@CommandHandler(UpdateStudySettingsCommand)
export class UpdateStudySettingsHandler implements ICommandHandler<
  UpdateStudySettingsCommand,
  StudySettings
> {
  constructor(
    @Inject(STUDY_SETTINGS_REPOSITORY)
    private readonly settingsRepo: IStudySettingsRepository,
  ) {}

  async execute({
    userId,
    settings: { newPerDay, reviewsPerDay },
  }: UpdateStudySettingsCommand): Promise<StudySettings> {
    const settings = { newPerDay, reviewsPerDay };
    await this.settingsRepo.save(userId, settings);
    return settings;
  }
}
