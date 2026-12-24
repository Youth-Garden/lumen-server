import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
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
  ) {}

  async execute({ userId }: GetAllBadgesQuery): Promise<BadgeResponseDto[]> {
    const [badges, savedProfile] = await Promise.all([
      this.badgeRepo.findAll(),
      this.profileRepo.findByUserId(userId),
    ]);
    const profile = savedProfile ?? LearningProfile.create(userId);
    const badgeByCode = new Map(badges.map((badge) => [badge.code, badge]));

    return profile.badgeProgress.flatMap(({ code, unlocked, ...progress }) => {
      const badge = badgeByCode.get(code);
      if (!badge) return [];
      const { name, description, icon } = badge;
      return [{ code, name, description, icon, unlocked, progress }];
    });
  }
}
