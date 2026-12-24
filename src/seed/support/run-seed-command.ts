import * as dotenv from 'dotenv';
import type { DataSource, EntityManager } from 'typeorm';
import { createSeedDataSource } from './seed-data-source';
import { resolveSeedTarget, SeedScope, SeedTarget } from './seed-environment';

export type SeedTask = (manager: EntityManager) => Promise<void>;

export async function runSeedCommand(
  scope: SeedScope,
  task: SeedTask,
  createDataSource: (target: SeedTarget) => DataSource = createSeedDataSource,
): Promise<void> {
  let dataSource: DataSource | undefined;
  try {
    dotenv.config({ quiet: true });
    const target = resolveSeedTarget(scope, process.env, process.argv.slice(2));
    console.log(
      `${scope} seed target: host=${target.host} port=${target.port} database=${target.database}`,
    );
    dataSource = createDataSource(target);
    await dataSource.initialize();
    await dataSource.transaction(task);
    console.log(`${scope} seed completed.`);
  } catch (error) {
    console.error(
      `${scope} seed failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  } finally {
    if (dataSource?.isInitialized) await dataSource.destroy();
  }
}
