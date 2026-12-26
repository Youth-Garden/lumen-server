import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { LEARNER_TIME_ZONE_REPOSITORY } from '../../../shared/application/ports/learner-time-zone.repository';
import type { ILearnerTimeZoneRepository } from '../../../shared/application/ports/learner-time-zone.repository';
import { AppException, CommonEx } from '../../../shared/domain/exceptions';
import { addDays, startOfDayInZone, toDayInZone } from '../../../shared/utils';
import type {
  ILearnerCalendars,
  LearnerCalendar,
} from '../application/ports/learner-calendar';

@Injectable()
export class LearnerCalendars implements ILearnerCalendars {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(LEARNER_TIME_ZONE_REPOSITORY)
    private readonly timeZoneRepo: ILearnerTimeZoneRepository,
  ) {}

  async findByUserId(userId: string): Promise<LearnerCalendar> {
    // The column has no zone: Postgres wrote it in the zone of its session.
    const [users, timeZone] = await Promise.all([
      this.dataSource.query<{ createdAt: Date }[]>(
        'SELECT created_at::timestamptz AS "createdAt" FROM iam_users WHERE id = $1',
        [userId],
      ),
      this.timeZoneRepo.findTimeZone(userId),
    ]);
    if (users.length === 0) throw new AppException(CommonEx.Unauthorized);

    const toLocalDate = (time: Date) => toDayInZone(time, timeZone);
    return {
      timeZone,
      accountCreatedAt: users[0].createdAt,
      toLocalDate,
      getStudyTime: (now) => ({
        now,
        endOfDay: startOfDayInZone(addDays(toLocalDate(now), 1), timeZone),
      }),
    };
  }
}
