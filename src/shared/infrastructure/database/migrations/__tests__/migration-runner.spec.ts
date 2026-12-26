import type { MigrationFile } from '../migration-files';
import { runMigrations } from '../migration-runner';

const file = (name: string): MigrationFile => ({
  name,
  sql: `-- ${name}`,
  checksum: `sum-${name}`,
});
const files = [file('0000_a.sql'), file('0001_b.sql'), file('0002_c.sql')];

describe('runMigrations', () => {
  const setup = (options: {
    history?: Record<string, string>;
    tableCount?: number;
    failOn?: string;
  }) => {
    const history = options.history && new Map(Object.entries(options.history));
    let recorded = history ?? new Map<string, string>();
    let snapshot = new Map(recorded);
    let hasHistory = history !== undefined;
    const executed: string[] = [];

    const query = jest.fn(
<<<<<<< HEAD
      (sql: string, params: unknown[] = []): Promise<unknown> => {
=======
      (sql: string, params: unknown[] = []): Promise<unknown[]> => {
>>>>>>> origin/lumen-complete
        if (sql.includes('to_regclass')) {
          return Promise.resolve([{ table: hasHistory ? 'found' : null }]);
        }
        if (sql.includes('pg_tables')) {
          return Promise.resolve([{ count: options.tableCount ?? 0 }]);
        }
        if (sql.startsWith('CREATE TABLE')) hasHistory = true;
        if (sql.startsWith('SELECT name')) {
          return Promise.resolve(
            [...recorded].map(([name, checksum]) => ({ name, checksum })),
          );
        }
        if (sql.startsWith('INSERT'))
          recorded.set(String(params[0]), String(params[1]));
        if (sql.startsWith('-- ')) {
          if (sql === `-- ${options.failOn}`) {
            return Promise.reject(new Error('syntax error'));
          }
          executed.push(sql.slice(3));
        }
        return Promise.resolve([]);
      },
    );
    const runner = {
      query,
      startTransaction: jest.fn(() => {
        snapshot = new Map(recorded);
        return Promise.resolve();
      }),
      commitTransaction: jest.fn(() => Promise.resolve()),
      rollbackTransaction: jest.fn(() => {
        recorded = snapshot;
        return Promise.resolve();
      }),
    };
    return {
      runner,
      executed,
      recordedNames: () => [...recorded.keys()],
      run: (baseline = false) => runMigrations(runner, files, { baseline }),
    };
  };

  it('should apply every file in order when the database is empty', async () => {
    const { run, executed, recordedNames } = setup({});

    await expect(run()).resolves.toEqual({
      baselined: [],
      applied: files.map(({ name }) => name),
    });
    expect(executed).toEqual(files.map(({ name }) => name));
    expect(recordedNames()).toEqual(executed);
  });

  it('should apply only new files when some are already recorded', async () => {
    const { run, executed } = setup({
      history: { '0000_a.sql': 'sum-0000_a.sql' },
    });

    await run();

    expect(executed).toEqual(['0001_b.sql', '0002_c.sql']);
  });

  it('should apply a missing file even when a later one is already recorded', async () => {
    const { run, executed } = setup({
      history: {
        '0000_a.sql': 'sum-0000_a.sql',
        '0002_c.sql': 'sum-0002_c.sql',
      },
    });

    await run();

    expect(executed).toEqual(['0001_b.sql']);
  });

  it('should roll back the failing file and keep earlier ones', async () => {
    const { run, runner, recordedNames } = setup({ failOn: '0001_b.sql' });

    await expect(run()).rejects.toThrow('0001_b.sql failed');
    expect(runner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(recordedNames()).toEqual(['0000_a.sql']);
    expect(runner.query).toHaveBeenLastCalledWith(
      expect.stringContaining('pg_advisory_unlock'),
      expect.anything(),
    );
  });

  it('should stop when an applied file was edited', async () => {
    const { run, executed } = setup({ history: { '0000_a.sql': 'old' } });

    await expect(run()).rejects.toThrow('must not be edited: 0000_a.sql');
    expect(executed).toEqual([]);
  });

  it('should change nothing when tables exist without history', async () => {
    const { run, runner } = setup({ tableCount: 5 });

    await expect(run()).rejects.toThrow('--baseline');
    expect(runner.startTransaction).not.toHaveBeenCalled();
  });

  it('should mark the first file as applied when baselining', async () => {
    const { run, executed } = setup({ tableCount: 5 });

    await expect(run(true)).resolves.toEqual({
      baselined: ['0000_a.sql'],
      applied: ['0001_b.sql', '0002_c.sql'],
    });
    expect(executed).toEqual(['0001_b.sql', '0002_c.sql']);
  });

  it.each([
    ['the database is empty', {}],
    ['history already exists', { history: {} }],
  ])('should reject baseline when %s', async (_label, options) => {
    const { run, executed } = setup(options);

    await expect(run(true)).rejects.toThrow('--baseline');
    expect(executed).toEqual([]);
  });

  it('should install extensions from the baseline file without running its table statements (AC-80)', async () => {
    const baselineFile: MigrationFile = {
      name: '0000_baseline_schema.sql',
      sql: [
        'CREATE EXTENSION IF NOT EXISTS "uuid-ossp";',
        'CREATE EXTENSION IF NOT EXISTS pg_trgm;',
        'CREATE TABLE "iam_users" (id uuid PRIMARY KEY);',
      ].join('\n'),
      checksum: 'sum-0000',
    };
    const migrationFiles = [baselineFile, file('0001_b.sql')];
    const extensionStatements: string[] = [];
    const { runner, executed, recordedNames } = setup({ tableCount: 5 });
    const originalQuery = runner.query.getMockImplementation()!;
    runner.query.mockImplementation((sql: string, params?: unknown[]) => {
      if (sql.startsWith('CREATE EXTENSION')) {
        extensionStatements.push(sql);
        return Promise.resolve([]);
      }
      return originalQuery(sql, params);
    });

    await expect(
      runMigrations(runner, migrationFiles, { baseline: true }),
    ).resolves.toEqual({
      baselined: ['0000_baseline_schema.sql'],
      applied: ['0001_b.sql'],
    });
    expect(extensionStatements).toEqual([
      'CREATE EXTENSION IF NOT EXISTS "uuid-ossp";',
      'CREATE EXTENSION IF NOT EXISTS pg_trgm;',
    ]);
    expect(executed).toEqual(['0001_b.sql']);
    expect(recordedNames()).toEqual(['0000_baseline_schema.sql', '0001_b.sql']);
  });

  it('should roll back, name the missing extension, and record no file when installing an extension fails (AC-81)', async () => {
    const baselineFile: MigrationFile = {
      name: '0000_baseline_schema.sql',
      sql: [
        'CREATE EXTENSION IF NOT EXISTS "uuid-ossp";',
        'CREATE EXTENSION IF NOT EXISTS pg_trgm;',
      ].join('\n'),
      checksum: 'sum-0000',
    };
    const migrationFiles = [baselineFile, file('0001_b.sql')];
    const { runner, executed, recordedNames } = setup({ tableCount: 5 });
    const originalQuery = runner.query.getMockImplementation()!;
    runner.query.mockImplementation((sql: string, params?: unknown[]) => {
      if (sql.includes('pg_trgm')) {
        return Promise.reject(
          new Error('permission denied to create extension "pg_trgm"'),
        );
      }
      return originalQuery(sql, params);
    });

    await expect(
      runMigrations(runner, migrationFiles, { baseline: true }),
    ).rejects.toThrow(/pg_trgm/);
    expect(runner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(recordedNames()).toEqual([]);
    expect(executed).toEqual([]);
    expect(runner.query).toHaveBeenLastCalledWith(
      expect.stringContaining('pg_advisory_unlock'),
      expect.anything(),
    );
  });
});
