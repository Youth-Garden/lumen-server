import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';
import { withServerTimeZone } from '../../../../shared/infrastructure/database/postgres-options';
import { describeError } from '../../../../shared/infrastructure/logging/describe-error';
import { DefinitionEntity } from '../entities/definition.entity';
import { ExampleEntity } from '../entities/example.entity';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { FolderEntity } from '../entities/folder.entity';
import { MemoryConversionEntity } from '../entities/memory-conversion.entity';
import { MemoryStateEntity } from '../entities/memory-state.entity';
import { SchedulerConfigEntity } from '../entities/scheduler-config.entity';
import { TopicEntity } from '../entities/topic.entity';
import { UserProgressEntity } from '../entities/user-progress.entity';
import { WordEntity } from '../entities/word.entity';
import { WordRelationEntity } from '../entities/word-relation.entity';

const DRY_RUN_FLAG = '--dry-run';

export async function runMemoryCommand(
  command: (dataSource: DataSource, isDryRun: boolean) => Promise<object>,
): Promise<void> {
  try {
    dotenv.config({ quiet: true });
    const args = process.argv.slice(2);
    const unknown = args.filter((arg) => arg !== DRY_RUN_FLAG);
    if (unknown.length > 0) {
      throw new Error(`Unknown option: ${unknown.join(' ')}`);
    }
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set.');

    const { hostname, port, pathname } = new URL(url);
    const isDryRun = args.includes(DRY_RUN_FLAG);
    console.log(
      `host=${hostname} port=${port || '5432'} database=${pathname.slice(1)} dryRun=${isDryRun}`,
    );
    const dataSource = await new DataSource(
      withServerTimeZone({
        url,
        entities: [
          DefinitionEntity,
          ExampleEntity,
          FlashcardEntity,
          FolderEntity,
          MemoryConversionEntity,
          MemoryStateEntity,
          SchedulerConfigEntity,
          TopicEntity,
          UserProgressEntity,
          WordEntity,
          WordRelationEntity,
        ],
      }),
    ).initialize();
    try {
      console.log(JSON.stringify(await command(dataSource, isDryRun), null, 2));
    } finally {
      await dataSource.destroy();
    }
  } catch (error) {
    console.error(describeError(error));
    process.exitCode = 1;
  }
}
