import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryBus, QueryHandler } from '@nestjs/cqrs';
import { addDays, toDayInZone } from '../../../../shared/utils';
import { GetAccountQuery } from '../../../iam/application/queries/get-account.query';
import type { AccountDetailResponseDto } from '../../../iam/application/responses/account.response.dto';
import { GetVocabularyOverviewQuery } from '../../../vocabulary/application/queries/get-vocabulary-overview.query';
import type { VocabularyOverviewResponseDto } from '../../../vocabulary/application/responses/vocabulary-overview.response.dto';
import { LearningProfile } from '../../domain/aggregates/learning-profile.aggregate';
import { ACTIVITY_REPOSITORY } from '../../domain/repositories/activity.repository.interface';
import type { IActivityRepository } from '../../domain/repositories/activity.repository.interface';
import { LEARNING_PROFILE_REPOSITORY } from '../../domain/repositories/learning-profile.repository.interface';
import type { ILearningProfileRepository } from '../../domain/repositories/learning-profile.repository.interface';
import { LearnerProgressResponseDto } from '../responses/learner-progress.response.dto';
import { GetLearnerProgressQuery } from './get-learner-progress.query';

const SHOWN_DAYS = 30;
const FIRST_DAY = '1970-01-01';

@QueryHandler(GetLearnerProgressQuery)
export class GetLearnerProgressHandler implements IQueryHandler<
  GetLearnerProgressQuery,
  LearnerProgressResponseDto
> {
  constructor(
    @Inject(LEARNING_PROFILE_REPOSITORY)
    private readonly profileRepository: ILearningProfileRepository,
    @Inject(ACTIVITY_REPOSITORY)
    private readonly activityRepository: IActivityRepository,
    private readonly queryBus: QueryBus,
  ) {}

  async execute({
    userId,
  }: GetLearnerProgressQuery): Promise<LearnerProgressResponseDto> {
    const { timeZone } = await this.queryBus.execute<
      GetAccountQuery,
      AccountDetailResponseDto
    >(new GetAccountQuery(userId));
    const [savedProfile, activeDays, { memoryLevels, dueCount }] =
      await Promise.all([
        this.profileRepository.findByUserId(userId),
        this.activityRepository.getHeatmapData(userId, FIRST_DAY),
        this.queryBus.execute<
          GetVocabularyOverviewQuery,
          VocabularyOverviewResponseDto
        >(new GetVocabularyOverviewQuery(userId)),
      ]);

    const profile = savedProfile ?? LearningProfile.create(userId);
    const days = activeDays.map(({ date }) => date);
    const today = toDayInZone(new Date(), timeZone);
    const firstShownDay = addDays(today, 1 - SHOWN_DAYS);
    return {
      currentStreak: profile.streakOn(today),
      longestStreak: profile.longestStreak(days),
      totalXpEarned: profile.totalXpEarned,
      memoryLevels,
      dueToday: dueCount,
      studyDays: days.filter((day) => day >= firstShownDay),
    };
  }
}
