import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LEARNER_TIME_ZONE_REPOSITORY } from '../../../../shared/application/ports/learner-time-zone.repository';
import type { ILearnerTimeZoneRepository } from '../../../../shared/application/ports/learner-time-zone.repository';
import { startOfDayInZone, toDayInZone } from '../../../../shared/utils';
import { GetDashboardQuery } from './get-dashboard.query';
import { LEARNING_PROFILE_REPOSITORY } from '../../domain/repositories/learning-profile.repository.interface';
import type { ILearningProfileRepository } from '../../domain/repositories/learning-profile.repository.interface';
import { ACTIVITY_REPOSITORY } from '../../domain/repositories/activity.repository.interface';
import type { IActivityRepository } from '../../domain/repositories/activity.repository.interface';
import { LearningProfile } from '../../domain/aggregates/learning-profile.aggregate';
import {
  DashboardResponseDto,
  DailyGoalHistoryItemDto,
} from '../responses/dashboard.response.dto';
import { DailyGoalHistoryEntity } from '../../infrastructure/entities/daily-goal-history.entity';

@QueryHandler(GetDashboardQuery)
export class GetDashboardHandler implements IQueryHandler<
  GetDashboardQuery,
  DashboardResponseDto
> {
  constructor(
    @Inject(LEARNING_PROFILE_REPOSITORY)
    private readonly profileRepo: ILearningProfileRepository,
    @Inject(ACTIVITY_REPOSITORY)
    private readonly activityRepo: IActivityRepository,
    @InjectRepository(DailyGoalHistoryEntity)
    private readonly goalHistoryRepo: Repository<DailyGoalHistoryEntity>,
    @Inject(LEARNER_TIME_ZONE_REPOSITORY)
    private readonly timeZoneRepo: ILearnerTimeZoneRepository,
  ) {}

  async execute(query: GetDashboardQuery): Promise<DashboardResponseDto> {
    const timeZone = await this.timeZoneRepo.findTimeZone(query.userId);
    const today = toDayInZone(new Date(), timeZone);
    const todayStudyMinutes = await this.activityRepo.findStudyMinutes(
      query.userId,
      today,
    );
    const profile = await this.loadProfile(
      query.userId,
      today,
      todayStudyMinutes > 0,
    );

    let rawHistories = await this.goalHistoryRepo.find({
      where: { userId: query.userId },
      order: { effectiveFrom: 'ASC' },
    });

    if (rawHistories.length === 0) {
      const initialHistory = this.goalHistoryRepo.create({
        userId: query.userId,
        targetMinutes: profile.dailyGoalMinutes,
        effectiveFrom: new Date(2020, 0, 1),
        effectiveTo: null,
      });
      await this.goalHistoryRepo.save(initialHistory);
      rawHistories = [initialHistory];
    }

    const mappedHistories: DailyGoalHistoryItemDto[] = rawHistories.map(
      (h) => ({
        targetMinutes: h.targetMinutes,
        effectiveFrom: h.effectiveFrom.toISOString(),
        effectiveTo: h.effectiveTo ? h.effectiveTo.toISOString() : null,
      }),
    );

    return new DashboardResponseDto(
      profile.streakOn(today),
      profile.lastActivityDay
        ? startOfDayInZone(profile.lastActivityDay, timeZone)
        : null,
      profile.points,
      profile.dailyGoalMinutes,
      todayStudyMinutes,
      profile.unlockedBadges,
      profile.streakFreezes,
      mappedHistories,
      profile.frozenDates,
    );
  }

  private async loadProfile(
    userId: string,
    today: string,
    hasActivityToday: boolean,
  ): Promise<LearningProfile> {
    const profile = await this.profileRepo.findByUserId(userId);
    if (profile && !profile.syncStreak(today, hasActivityToday)) {
      return profile;
    }

    return this.profileRepo.update(userId, (current) => {
      current.syncStreak(today, hasActivityToday);
      return current;
    });
  }
}
