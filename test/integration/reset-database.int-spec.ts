import { DataSource } from 'typeorm';
import { resetDatabase } from '../../src/seed/reset/reset-database';
import { createTestDatabase, TestDatabase } from './support/test-database';

const TABLES_FILLED_BY_MIGRATIONS = ['iam_roles', 'vocab_scheduler_configs'];

describe('Database reset on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
    }).initialize();
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  it('should empty every table except those filled by migrations', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    const query = jest.spyOn(dataSource.manager, 'query');

    await resetDatabase(dataSource.manager);

    const [sql] = query.mock.calls[0];
    const tables = await dataSource.query<{ name: string }[]>(
      `SELECT tablename AS name FROM pg_tables
       WHERE schemaname = 'public' AND tablename <> 'schema_migrations'`,
    );
    const kept = tables
      .map(({ name }) => name)
      .filter((name) => !sql.includes(`"${name}"`));
    expect(kept.sort()).toEqual(TABLES_FILLED_BY_MIGRATIONS);
  });
});
