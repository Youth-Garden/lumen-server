import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import type { ILearningProfileRepository } from '../../domain/repositories/learning-profile.repository.interface';
import { LEARNING_PROFILE_REPOSITORY } from '../../domain/repositories/learning-profile.repository.interface';
import { BuyStreakFreezeCommand } from './buy-streak-freeze.command';

@CommandHandler(BuyStreakFreezeCommand)
export class BuyStreakFreezeHandler implements ICommandHandler<
  BuyStreakFreezeCommand,
  void
> {
  constructor(
    @Inject(LEARNING_PROFILE_REPOSITORY)
    private readonly profileRepo: ILearningProfileRepository,
  ) {}

  async execute(command: BuyStreakFreezeCommand): Promise<void> {
    await this.profileRepo.update(command.userId, (profile) =>
      profile.buyStreakFreeze(),
    );
  }
}
