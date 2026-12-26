import { Inject } from '@nestjs/common';
import { EventsHandler, IEventHandler } from '@nestjs/cqrs';
import { randomUUID } from 'crypto';
import { DictationCompletedEvent } from '../../../../shared/domain/events/dictation-completed.event';
import { Activity } from '../../domain/entities/activity.entity';
import { ActivityType } from '../../domain/enums/progress.enum';
import { LEARNING_PROFILE_REPOSITORY } from '../../domain/repositories/learning-profile.repository.interface';
import type { ILearningProfileRepository } from '../../domain/repositories/learning-profile.repository.interface';

@EventsHandler(DictationCompletedEvent)
export class DictationCompletedListener implements IEventHandler<DictationCompletedEvent> {
  constructor(
    @Inject(LEARNING_PROFILE_REPOSITORY)
    private readonly profileRepo: ILearningProfileRepository,
  ) {}

  async handle(event: DictationCompletedEvent): Promise<void> {
    await this.profileRepo.recordActivities(event.userId, [
      Activity.create(
        randomUUID(),
        event.userId,
        ActivityType.DICTATION_COMPLETED,
        event.title,
        `Earned ${event.xpEarned} XP`,
        event.xpEarned,
        event.durationMinutes,
        event.completedAt,
        event.localDate,
      ),
    ]);
  }
}
