import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import { Activity } from '../../domain/entities/activity.entity';
import { IActivityRepository } from '../../domain/repositories/activity.repository.interface';
import { ActivityEntity } from '../entities/activity.entity';

@Injectable()
export class ActivityRepository
  extends BaseRepository<ActivityEntity>
  implements IActivityRepository
{
  constructor(
    @InjectRepository(ActivityEntity)
    protected readonly repository: Repository<ActivityEntity>,
  ) {
    super(repository);
  }

  async findByUserId(
    userId: string,
    page: number,
    limit: number,
  ): Promise<Activity[]> {
    const offset = (page - 1) * limit;
    const entities = await this.repository.find({
      where: { userId },
      order: { timestamp: 'DESC' },
      skip: offset,
      take: limit,
    });

    return entities.map((entity) => this.toDomain(entity));
  }

  async findTodayActivities(userId: string): Promise<Activity[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const entities = await this.repository
      .createQueryBuilder('activity')
      .where('activity.userId = :userId', { userId })
      .andWhere('activity.timestamp >= :today', { today })
      .orderBy('activity.timestamp', 'DESC')
      .getMany();

    return entities.map((entity) => this.toDomain(entity));
  }

  async getHeatmapData(
    userId: string,
    startDate: Date,
    endDate?: Date,
  ): Promise<{ date: string; count: number }[]> {
    const qb = this.repository
      .createQueryBuilder('activity')
      .select("to_char(activity.timestamp, 'YYYY-MM-DD')", 'date')
      .addSelect('COUNT(activity.id)::int', 'count')
      .where('activity.userId = :userId', { userId })
      .andWhere('activity.timestamp >= :startDate', { startDate });

    if (endDate) {
      qb.andWhere('activity.timestamp <= :endDate', { endDate });
    }

    return qb
      .groupBy('1')
      .orderBy('1', 'ASC')
      .getRawMany<{ date: string; count: number }>();
  }

  private toDomain(entity: ActivityEntity): Activity {
    return Activity.restore(
      entity.id,
      entity.userId,
      entity.type,
      entity.title,
      entity.description,
      entity.xpEarned,
      entity.durationMinutes,
      entity.timestamp,
    );
  }
}
