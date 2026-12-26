import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LearningProfileEntity } from './infrastructure/entities/learning-profile.entity';
import { LearningProfileRepository } from './infrastructure/repositories/learning-profile.repository';
import { LEARNING_PROFILE_REPOSITORY } from './domain/repositories/learning-profile.repository.interface';
import { ActivityEntity } from './infrastructure/entities/activity.entity';
import { BadgeEntity } from './infrastructure/entities/badge.entity';
import { ActivityRepository } from './infrastructure/repositories/activity.repository';
import { ACTIVITY_REPOSITORY } from './domain/repositories/activity.repository.interface';
import { BadgeRepository } from './infrastructure/repositories/badge.repository';
import { LeaderboardRepository } from './infrastructure/repositories/leaderboard.repository';
import { BADGE_REPOSITORY } from './application/ports/badge.repository';
import { LEADERBOARD_REPOSITORY } from './application/ports/leaderboard.repository';
import { LearnerTimeZoneModule } from '../../shared/infrastructure/learner-time-zone/learner-time-zone.module';
import { WordsStudiedListener } from './application/event-handlers/words-studied.listener';
import { DictationCompletedListener } from './application/event-handlers/dictation-completed.listener';
import { GetDashboardHandler } from './application/queries/get-dashboard.handler';
import { GetRecentActivitiesHandler } from './application/queries/get-recent-activities.handler';
import { GetLeaderboardHandler } from './application/queries/get-leaderboard.handler';
import { GetAllBadgesHandler } from './application/queries/get-all-badges.handler';
import { GetHeatmapHandler } from './application/queries/get-heatmap.handler';
import { BuyStreakFreezeHandler } from './application/commands/buy-streak-freeze.handler';
import { UpdateProgressSettingsHandler } from './application/commands/update-progress-settings.handler';
import { GetLearnerAnalyticsHandler } from './application/queries/get-learner-analytics.handler';
import { GetLearnerProgressHandler } from './application/queries/get-learner-progress.handler';
import { LearnerAnalyticsController } from './presentation/http/learner-analytics.controller';
import { LearnerProgressController } from './presentation/http/learner-progress.controller';
import { ProgressController } from './presentation/http/progress.controller';

import { DailyGoalHistoryEntity } from './infrastructure/entities/daily-goal-history.entity';

const EventHandlers = [WordsStudiedListener, DictationCompletedListener];
const QueryHandlers = [
  GetDashboardHandler,
  GetRecentActivitiesHandler,
  GetLeaderboardHandler,
  GetAllBadgesHandler,
  GetHeatmapHandler,
  GetLearnerProgressHandler,
  GetLearnerAnalyticsHandler,
];
const CommandHandlers = [UpdateProgressSettingsHandler, BuyStreakFreezeHandler];

@Module({
  imports: [
    CqrsModule,
    LearnerTimeZoneModule,
    TypeOrmModule.forFeature([
      LearningProfileEntity,
      ActivityEntity,
      BadgeEntity,
      DailyGoalHistoryEntity,
    ]),
  ],
  controllers: [
    ProgressController,
    LearnerProgressController,
    LearnerAnalyticsController,
  ],
  providers: [
    ...EventHandlers,
    ...QueryHandlers,
    ...CommandHandlers,
    {
      provide: LEARNING_PROFILE_REPOSITORY,
      useClass: LearningProfileRepository,
    },
    {
      provide: ACTIVITY_REPOSITORY,
      useClass: ActivityRepository,
    },
    {
      provide: BADGE_REPOSITORY,
      useClass: BadgeRepository,
    },
    {
      provide: LEADERBOARD_REPOSITORY,
      useClass: LeaderboardRepository,
    },
  ],
})
export class ProgressModule {}
