import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { describeError } from '../../../../shared/infrastructure/logging/describe-error';
import { SESSION_REPOSITORY } from '../../domain/repositories/session.repository.interface';
import type { ISessionRepository } from '../../domain/repositories/session.repository.interface';

@Injectable()
export class ExpiredSessionCleanupJob {
  private readonly logger = new Logger(ExpiredSessionCleanupJob.name);

  constructor(
    @Inject(SESSION_REPOSITORY)
    private readonly sessionRepository: ISessionRepository,
  ) {}

  /** Hourly, because a server that sleeps at night would miss a daily run. */
  @Cron(CronExpression.EVERY_HOUR)
  async run(): Promise<void> {
    try {
      const count = await this.sessionRepository.deleteExpired();
      if (count > 0) this.logger.log(`Deleted ${count} expired sessions`);
    } catch (error) {
      this.logger.error(
        'Deleting expired sessions failed',
        describeError(error),
      );
    }
  }
}
