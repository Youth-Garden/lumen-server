import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { UpdateProgressSettingsCommand } from './update-progress-settings.command';
import { Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import type { ILearningProfileRepository } from '../../domain/repositories/learning-profile.repository.interface';
import { LEARNING_PROFILE_REPOSITORY } from '../../domain/repositories/learning-profile.repository.interface';
import { DailyGoalHistoryEntity } from '../../infrastructure/entities/daily-goal-history.entity';

@CommandHandler(UpdateProgressSettingsCommand)
export class UpdateProgressSettingsHandler implements ICommandHandler<
  UpdateProgressSettingsCommand,
  void
> {
  constructor(
    @Inject(LEARNING_PROFILE_REPOSITORY)
    private readonly profileRepo: ILearningProfileRepository,
    @InjectRepository(DailyGoalHistoryEntity)
    private readonly goalHistoryRepo: Repository<DailyGoalHistoryEntity>,
  ) {}

  async execute(command: UpdateProgressSettingsCommand): Promise<void> {
    const { userId, dailyGoalMinutes } = command;
    if (!dailyGoalMinutes) return;

    const previousGoal = await this.profileRepo.update(userId, (profile) => {
      const current = profile.dailyGoalMinutes;
      profile.updateSettings(dailyGoalMinutes);
      return current;
    });
    if (previousGoal === dailyGoalMinutes) return;

    const now = new Date();
    const activeHistory = await this.goalHistoryRepo.findOne({
      where: { userId, effectiveTo: IsNull() },
      order: { effectiveFrom: 'DESC' },
    });

    if (activeHistory) {
      activeHistory.effectiveTo = now;
      await this.goalHistoryRepo.save(activeHistory);
    } else {
      const initialHistory = this.goalHistoryRepo.create({
        userId,
        targetMinutes: previousGoal,
        effectiveFrom: new Date(2020, 0, 1),
        effectiveTo: now,
      });
      await this.goalHistoryRepo.save(initialHistory);
    }

    const newHistory = this.goalHistoryRepo.create({
      userId,
      targetMinutes: dailyGoalMinutes,
      effectiveFrom: now,
      effectiveTo: null,
    });
    await this.goalHistoryRepo.save(newHistory);
  }
}
