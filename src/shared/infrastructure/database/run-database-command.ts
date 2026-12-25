import { existsSync } from 'fs';
import { DataSource, EntityManager } from 'typeorm';
import type { DataSourceOptions } from 'typeorm';
import { withServerTimeZone } from './postgres-options';

/** Runs a server command in one transaction on DATABASE_URL. */
export async function runDatabaseCommand(
  entities: DataSourceOptions['entities'],
  task: (manager: EntityManager) => Promise<string[]>,
): Promise<void> {
  try {
    if (existsSync('.env')) process.loadEnvFile('.env');
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set.');

    const { hostname, port, pathname } = new URL(url);
    console.log(
      `Database: host=${hostname} port=${port || '5432'} name=${pathname.slice(1)}`,
    );

    const dataSource = new DataSource(withServerTimeZone({ url, entities }));
    await dataSource.initialize();
    try {
      const lines = await dataSource.transaction(task);
      lines.forEach((line) => console.log(line));
    } finally {
      await dataSource.destroy();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
