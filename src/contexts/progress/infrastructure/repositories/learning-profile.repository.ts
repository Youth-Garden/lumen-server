import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import { LearningProfile } from '../../domain/aggregates/learning-profile.aggregate';
import { Activity } from '../../domain/entities/activity.entity';
import { ILearningProfileRepository } from '../../domain/repositories/learning-profile.repository.interface';
import { ActivityEntity } from '../entities/activity.entity';
import { LearningProfileEntity } from '../entities/learning-profile.entity';
import { toActivityEntity } from './activity.mapper';

@Injectable()
export class LearningProfileRepository
  extends BaseRepository<LearningProfileEntity>
  implements ILearningProfileRepository
{
  constructor(
    @InjectRepository(LearningProfileEntity)
    private readonly repo: Repository<LearningProfileEntity>,
  ) {
    super(repo);
  }

  async findByUserId(userId: string): Promise<LearningProfile | null> {
    const entity = await this.repo.findOneBy({ userId });
    return entity ? this.toDomain(entity) : null;
  }

  async update<T>(
    userId: string,
    change: (profile: LearningProfile) => T,
  ): Promise<T> {
    return this.repo.manager.transaction((manager) =>
      this.updateLocked(manager, userId, change),
    );
  }

  async recordActivities(
    userId: string,
    activities: Activity[],
  ): Promise<void> {
    const points = activities.reduce(
      (sum, activity) => sum + activity.xpEarned,
      0,
    );
    await this.repo.manager.transaction(async (manager) => {
      await this.updateLocked(manager, userId, (profile) =>
        profile.recordActivity(points),
      );
      await manager.insert(ActivityEntity, activities.map(toActivityEntity));
    });
  }

  private async updateLocked<T>(
    manager: EntityManager,
    userId: string,
    change: (profile: LearningProfile) => T,
  ): Promise<T> {
    await manager
      .createQueryBuilder()
      .insert()
      .into(LearningProfileEntity)
      .values({ userId })
      .orIgnore()
      .execute();
    const entity = await manager.findOneOrFail(LearningProfileEntity, {
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });

    const profile = this.toDomain(entity);
    const result = change(profile);

    entity.streak = profile.currentStreak;
    entity.lastActivityDate = profile.lastActivity;
    entity.totalPoints = profile.points;
    entity.totalXpEarned = profile.totalXpEarned;
    entity.dailyGoalMinutes = profile.dailyGoalMinutes;
    entity.unlockedBadges = profile.unlockedBadges;
    entity.streakFreezes = profile.streakFreezes;
    entity.frozenDates = profile.frozenDates;
    await manager.save(entity);

    return result;
  }

  private toDomain(entity: LearningProfileEntity): LearningProfile {
    const profile = LearningProfile.reconstitute(
      entity.userId,
      entity.streak,
      entity.lastActivityDate,
      entity.totalPoints,
      entity.totalXpEarned,
      entity.dailyGoalMinutes,
      entity.streakFreezes,
      entity.frozenDates ?? [],
    );
    profile.restoreBadges(entity.unlockedBadges ?? []);
    return profile;
  }
}
