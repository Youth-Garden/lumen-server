import type { StudySettings } from '../../domain/memory/study-settings';

export class UpdateStudySettingsCommand {
  constructor(
    public readonly userId: string,
    public readonly settings: StudySettings,
  ) {}
}
