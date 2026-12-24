import { Inject } from '@nestjs/common';
import { EventsHandler, IEventHandler } from '@nestjs/cqrs';
import { randomUUID } from 'crypto';
import { FlashcardsReviewedEvent } from '../../../../shared/domain/events/flashcards-reviewed.event';
import {
  MINUTES_PER_REVIEWED_FLASHCARD,
  XP_PER_REVIEWED_FLASHCARD,
} from '../../domain/constants/progress.constants';
import { Activity } from '../../domain/entities/activity.entity';
import { ActivityType } from '../../domain/enums/progress.enum';
import { LEARNING_PROFILE_REPOSITORY } from '../../domain/repositories/learning-profile.repository.interface';
import type { ILearningProfileRepository } from '../../domain/repositories/learning-profile.repository.interface';

@EventsHandler(FlashcardsReviewedEvent)
export class FlashcardsReviewedListener implements IEventHandler<FlashcardsReviewedEvent> {
  constructor(
    @Inject(LEARNING_PROFILE_REPOSITORY)
    private readonly profileRepo: ILearningProfileRepository,
  ) {}

  async handle({
    userId,
    flashcardIds,
  }: FlashcardsReviewedEvent): Promise<void> {
    const activities = flashcardIds.map(() =>
      Activity.create(
        randomUUID(),
        userId,
        ActivityType.FLASHCARD_REVIEWED,
        'Reviewed Flashcard',
        `Earned ${XP_PER_REVIEWED_FLASHCARD} XP`,
        XP_PER_REVIEWED_FLASHCARD,
        MINUTES_PER_REVIEWED_FLASHCARD,
      ),
    );

    await this.profileRepo.recordActivities(userId, activities);
  }
}
