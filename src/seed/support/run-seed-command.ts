import * as dotenv from 'dotenv';
import type { DataSource, EntityManager } from 'typeorm';
import { createSeedDataSource } from './seed-data-source';
import { resolveSeedTarget, SeedScope, SeedTarget } from './seed-environment';

export const DRY_RUN_FLAG = '--dry-run';

export interface SeedOptions {
  dryRun: boolean;
}

export type SeedTask = (
  manager: EntityManager,
  options: SeedOptions,
) => Promise<void>;

export async function runSeedCommand(
  scope: SeedScope,
  task: SeedTask,
  createDataSource: (target: SeedTarget) => DataSource = createSeedDataSource,
): Promise<void> {
  let dataSource: DataSource | undefined;
  try {
    dotenv.config({ quiet: true });
    const args = process.argv.slice(2);
    const dryRun = args.includes(DRY_RUN_FLAG);
    if (dryRun && scope !== SeedScope.CONTENT) {
      throw new Error(`${DRY_RUN_FLAG} works only with content.`);
    }
    const target = resolveSeedTarget(scope, process.env, args);
    console.log(
      `${scope} seed target: host=${target.host} port=${target.port} database=${target.database}`,
    );
    dataSource = createDataSource(target);
    await dataSource.initialize();
    await dataSource.transaction(async (manager) => {
      // Postgres itself refuses any write during a dry run.
      if (dryRun) await manager.query('SET TRANSACTION READ ONLY');
      await task(manager, { dryRun });
    });
    console.log(
      dryRun
        ? `${scope} seed checked. Nothing was written.`
        : `${scope} seed completed.`,
    );
  } catch (error) {
    console.error(
      `${scope} seed failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  } finally {
    if (dataSource?.isInitialized) await dataSource.destroy();
  }
}
