import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { LEARNER_TIME_ZONE_REPOSITORY } from '../../../../shared/application/ports/learner-time-zone.repository';
import type { ILearnerTimeZoneRepository } from '../../../../shared/application/ports/learner-time-zone.repository';
import { toDayInZone } from '../../../../shared/utils';
import { LearningProfile } from '../../domain/aggregates/learning-profile.aggregate';
import { LEARNING_PROFILE_REPOSITORY } from '../../domain/repositories/learning-profile.repository.interface';
import type { ILearningProfileRepository } from '../../domain/repositories/learning-profile.repository.interface';
import { BADGE_REPOSITORY } from '../ports/badge.repository';
import type { IBadgeRepository } from '../ports/badge.repository';
import { BadgeResponseDto } from '../responses/badge.response.dto';
import { GetAllBadgesQuery } from './get-all-badges.query';

@QueryHandler(GetAllBadgesQuery)
export class GetAllBadgesHandler implements IQueryHandler<
  GetAllBadgesQuery,
  BadgeResponseDto[]
> {
  constructor(
    @Inject(BADGE_REPOSITORY)
    private readonly badgeRepo: IBadgeRepository,
    @Inject(LEARNING_PROFILE_REPOSITORY)
    private readonly profileRepo: ILearningProfileRepository,
    @Inject(LEARNER_TIME_ZONE_REPOSITORY)
    private readonly timeZoneRepo: ILearnerTimeZoneRepository,
  ) {}

  async execute({ userId }: GetAllBadgesQuery): Promise<BadgeResponseDto[]> {
    const [badges, savedProfile, timeZone] = await Promise.all([
      this.badgeRepo.findAll(),
      this.profileRepo.findByUserId(userId),
      this.timeZoneRepo.findTimeZone(userId),
    ]);
    const profile = savedProfile ?? LearningProfile.create(userId);
    const badgeByCode = new Map(badges.map((badge) => [badge.code, badge]));

    const today = toDayInZone(new Date(), timeZone);
    return profile
      .badgeProgressOn(today)
      .flatMap(({ code, unlocked, ...progress }) => {
        const badge = badgeByCode.get(code);
        if (!badge) return [];
        const { name, description, icon } = badge;
        return [{ code, name, description, icon, unlocked, progress }];
      });
  }
}
