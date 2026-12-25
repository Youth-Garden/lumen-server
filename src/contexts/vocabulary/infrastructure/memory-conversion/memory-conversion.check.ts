import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MemoryConversionEntity } from '../entities/memory-conversion.entity';
import { UserProgressEntity } from '../entities/user-progress.entity';

/** Without the conversion, learners would look as if they had learned nothing. */
@Injectable()
export class MemoryConversionCheck implements OnModuleInit {
  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    const [hasOldProgress, isConverted] = await Promise.all([
      this.dataSource.getRepository(UserProgressEntity).exists(),
      this.dataSource.getRepository(MemoryConversionEntity).exists(),
    ]);
    if (hasOldProgress && !isConverted) {
      throw new Error(
        'The learning progress in this database was not converted. Run "pnpm memory:convert", then start the app again.',
      );
    }
  }
}
