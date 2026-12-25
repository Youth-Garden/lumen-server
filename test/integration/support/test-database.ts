import { randomUUID } from 'crypto';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { readMigrationFiles } from '../../../src/shared/infrastructure/database/migrations/migration-files';
import { runMigrations } from '../../../src/shared/infrastructure/database/migrations/migration-runner';
import { withServerTimeZone } from '../../../src/shared/infrastructure/database/postgres-options';

const LOCAL_HOSTS = ['127.0.0.1', 'localhost'];

export interface TestDatabase {
  url: string;
  drop(): Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const serverUrl = process.env.TEST_DATABASE_URL;
  if (!serverUrl) {
    throw new Error(
      'Set TEST_DATABASE_URL to a local Postgres server. Each run creates its own database and drops it.',
    );
  }
  const url = new URL(serverUrl);
  if (!LOCAL_HOSTS.includes(url.hostname)) {
    throw new Error('TEST_DATABASE_URL must point to a local Postgres server.');
  }

  const name = `lumen_test_${randomUUID().replaceAll('-', '')}`;
  await runOnServer(serverUrl, `CREATE DATABASE ${name}`);
  url.pathname = `/${name}`;
  const drop = () =>
    runOnServer(serverUrl, `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);

  try {
    await migrate(url.href);
  } catch (error) {
    await drop();
    throw error;
  }
  return { url: url.href, drop };
}

async function runOnServer(url: string, sql: string): Promise<void> {
  const server = await new DataSource({ type: 'postgres', url }).initialize();
  try {
    await server.query(sql);
  } finally {
    await server.destroy();
  }
}

async function migrate(url: string): Promise<void> {
  const dataSource = await new DataSource(
    withServerTimeZone({ url }),
  ).initialize();
  const runner = dataSource.createQueryRunner();
  try {
    await runMigrations(
      runner,
      await readMigrationFiles(path.join(__dirname, '../../../migrations')),
      { baseline: false },
    );
  } finally {
    await runner.release();
    await dataSource.destroy();
  }
}
