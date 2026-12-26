import * as path from 'path';
import { DataSource } from 'typeorm';
import { withServerTimeZone } from '../postgres-options';
import { readMigrationFiles } from './migration-files';
import { runMigrations } from './migration-runner';

const MIGRATIONS_DIRECTORY = path.join(process.cwd(), 'migrations');
const BASELINE_FLAG = '--baseline';

async function loadEnvIfAvailable(): Promise<void> {
  try {
    const dotenv = await import('dotenv');
    dotenv.config({ quiet: true });
  } catch {
    // Production images prune devDependencies (including dotenv); env vars come from the runtime.
  }
}

async function main(): Promise<void> {
  await loadEnvIfAvailable();
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== BASELINE_FLAG);
  if (unknown.length > 0) {
    throw new Error(`Unknown option: ${unknown.join(' ')}`);
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set.');
  }

  const { hostname, port, pathname } = new URL(process.env.DATABASE_URL);
  console.log(
    `Migrating host=${hostname} port=${port || '5432'} database=${pathname.slice(1)}`,
  );

  const dataSource = new DataSource(
    withServerTimeZone({
      url: process.env.DATABASE_URL,
    }),
  );
  await dataSource.initialize();
  try {
    const runner = dataSource.createQueryRunner();
    try {
      const result = await runMigrations(
        runner,
        await readMigrationFiles(MIGRATIONS_DIRECTORY),
        { baseline: args.includes(BASELINE_FLAG) },
      );
      result.baselined.forEach((name) => console.log(`baseline ${name}`));
      result.applied.forEach((name) => console.log(`applied  ${name}`));
      if (result.applied.length === 0) console.log('Database is up to date.');
    } finally {
      await runner.release();
    }
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
