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
    const pointsByDay = new Map<string, number>();
    for (const { localDate, xpEarned } of activities) {
      pointsByDay.set(localDate, (pointsByDay.get(localDate) ?? 0) + xpEarned);
    }
    const days = [...pointsByDay].sort(([a], [b]) => a.localeCompare(b));

    await this.repo.manager.transaction(async (manager) => {
      await this.updateLocked(manager, userId, async (profile) => {
        const activeDays = days.every(([day]) => profile.isLastActiveDay(day))
          ? []
          : await this.findActiveDays(manager, userId);
        for (const [day, points] of days) {
          profile.recordActivity(points, day, activeDays);
          activeDays.push(day);
        }
      });
      await manager.insert(ActivityEntity, activities.map(toActivityEntity));
    });
  }

  private async findActiveDays(
    manager: EntityManager,
    userId: string,
  ): Promise<string[]> {
    const rows = await manager.query<{ day: string }[]>(
      `SELECT DISTINCT to_char("localDate", 'YYYY-MM-DD') AS day
       FROM activities WHERE "userId" = $1`,
      [userId],
    );
    return rows.map(({ day }) => day);
  }

  private async updateLocked<T>(
    manager: EntityManager,
    userId: string,
    change: (profile: LearningProfile) => T | Promise<T>,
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
    const result = await change(profile);

    entity.streak = profile.currentStreak;
    entity.lastActivityDate = profile.lastActivityDay;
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
