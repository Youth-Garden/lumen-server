import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { ILearnerTimeZoneRepository } from '../../application/ports/learner-time-zone.repository';
import { DEFAULT_TIME_ZONE } from '../../constants/time-zone.constants';

@Injectable()
export class LearnerTimeZoneRepository implements ILearnerTimeZoneRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findTimeZone(userId: string): Promise<string> {
    const users = await this.dataSource.query<{ timeZone: string }[]>(
      'SELECT "timeZone" FROM iam_users WHERE id = $1',
      [userId],
    );
    return users.length > 0 ? users[0].timeZone : DEFAULT_TIME_ZONE;
  }
}
