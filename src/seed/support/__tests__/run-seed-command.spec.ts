import { DataSource, EntityManager } from 'typeorm';
import { runSeedCommand } from '../run-seed-command';
import { SeedScope } from '../seed-environment';

jest.mock('dotenv', () => ({ config: jest.fn() }));

describe('runSeedCommand', () => {
  const originalEnv = process.env;
  const originalExitCode = process.exitCode;
  let dataSource: DataSource;
  let initialize: jest.SpyInstance;
  let destroy: jest.SpyInstance;

  beforeEach(() => {
    process.env = {
      NODE_ENV: 'development',
      DATABASE_URL: 'postgres://user:secret@localhost:5432/lumen_data',
    };
    process.exitCode = undefined;
    jest.spyOn(console, 'log').mockImplementation();
    jest.spyOn(console, 'error').mockImplementation();
    dataSource = new DataSource({ type: 'postgres' });
    initialize = jest.spyOn(dataSource, 'initialize').mockImplementation(() => {
      Object.defineProperty(dataSource, 'isInitialized', { value: true });
      return Promise.resolve(dataSource);
    });
    destroy = jest.spyOn(dataSource, 'destroy').mockResolvedValue();
    jest
      .spyOn(dataSource, 'transaction')
      .mockImplementation((run: unknown) =>
        (run as (manager: EntityManager) => Promise<unknown>)(
          dataSource.manager,
        ),
      );
  });

  afterEach(() => {
    process.env = originalEnv;
    process.exitCode = originalExitCode;
    jest.restoreAllMocks();
  });

  it('should set a failing exit code and close the connection when the task fails', async () => {
    await runSeedCommand(
      SeedScope.CONTENT,
      () => Promise.reject(new Error('broken data')),
      () => dataSource,
    );

    expect(process.exitCode).toBe(1);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('should close the connection and keep a clean exit code when the task succeeds', async () => {
    const task = jest.fn().mockResolvedValue(undefined);

    await runSeedCommand(SeedScope.CONTENT, task, () => dataSource);

    expect(task).toHaveBeenCalledWith(dataSource.manager, { dryRun: false });
    expect(process.exitCode).toBeUndefined();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('should not connect when NODE_ENV is production', async () => {
    process.env.NODE_ENV = 'production';

    await runSeedCommand(SeedScope.CONTENT, jest.fn(), () => dataSource);

    expect(initialize).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  describe('with --dry-run', () => {
    const originalArgs = process.argv;

    beforeEach(() => {
      process.argv = [...originalArgs.slice(0, 2), '--dry-run'];
    });

    afterEach(() => {
      process.argv = originalArgs;
    });

    it('should make the transaction read-only when loading content', async () => {
      const query = jest
        .spyOn(dataSource.manager, 'query')
        .mockResolvedValue(undefined);
      const task = jest.fn().mockResolvedValue(undefined);

      await runSeedCommand(SeedScope.CONTENT, task, () => dataSource);

      expect(query).toHaveBeenCalledWith('SET TRANSACTION READ ONLY');
      expect(task).toHaveBeenCalledWith(dataSource.manager, { dryRun: true });
    });

    it('should refuse when the scope would write anyway', async () => {
      const task = jest.fn();

      await runSeedCommand(SeedScope.DEMO, task, () => dataSource);

      expect(task).not.toHaveBeenCalled();
      expect(process.exitCode).toBe(1);
    });
  });
});
