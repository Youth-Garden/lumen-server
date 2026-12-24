import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import { startOfDay } from '../../../../shared/utils';
import { ActivityType } from '../../domain/enums/progress.enum';
import { Activity } from '../../domain/entities/activity.entity';
import {
  type DailyActivityTotal,
  IActivityRepository,
} from '../../domain/repositories/activity.repository.interface';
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

  async findDailyTotals(
    userId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<DailyActivityTotal>> {
    const types = Object.values(ActivityType);
    const [items, [{ total }]] = await Promise.all([
      this.repository.query<DailyActivityTotal[]>(
        `SELECT
           to_char("timestamp", 'YYYY-MM-DD') AS date,
           type,
           COUNT(*)::int AS count,
           SUM("xpEarned")::int AS "xpEarned",
           SUM("durationMinutes")::int AS "durationMinutes"
         FROM activities
         WHERE "userId" = $1 AND type = ANY($2)
         GROUP BY 1, 2
         ORDER BY 1 DESC, 2 ASC
         LIMIT $3 OFFSET $4`,
        [userId, types, limit, (page - 1) * limit],
      ),
      this.repository.query<[{ total: number }]>(
        `SELECT COUNT(DISTINCT ("timestamp"::date, type))::int AS total
         FROM activities
         WHERE "userId" = $1 AND type = ANY($2)`,
        [userId, types],
      ),
    ]);
    return { items, total };
  }

  async findTodayActivities(userId: string): Promise<Activity[]> {
    const today = startOfDay(new Date());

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
