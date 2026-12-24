import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { describeError } from './shared/infrastructure/logging/describe-error';

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(private readonly dataSource: DataSource) {}

  async healthCheck(): Promise<{ status: string; db: string }> {
    try {
      await this.dataSource.query('SELECT 1');
      return { status: 'ok', db: 'connected' };
    } catch (error) {
      this.logger.error(
        'Database connection failed in health check',
        describeError(error),
      );
      return { status: 'ok', db: 'disconnected' };
    }
  }
}
