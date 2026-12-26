import type { MigrationFile } from './migration-files';

const HISTORY_TABLE = 'schema_migrations';
const ADVISORY_LOCK_ID = 727_001;
const EXTENSION_STATEMENT_PATTERN =
  /^\s*CREATE\s+EXTENSION\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"([^"]+)"|([a-zA-Z0-9_-]+))\s*;/gim;

interface ExtensionStatement {
  name: string;
  statement: string;
}

function extractBaselineExtensions(sql: string): ExtensionStatement[] {
  const extensions: ExtensionStatement[] = [];
  for (const match of sql.matchAll(EXTENSION_STATEMENT_PATTERN)) {
    const name = match[1] ?? match[2];
    if (name) {
      extensions.push({ name, statement: match[0].trim() });
    }
  }
  return extensions;
}

async function ensureBaselineExtensions(
  runner: MigrationConnection,
  file: MigrationFile,
): Promise<void> {
  for (const extension of extractBaselineExtensions(file.sql)) {
    try {
      await runner.query(extension.statement);
    } catch (error) {
      throw new Error(
        `Failed to install required extension "${extension.name}" from ${file.name}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
  }
}

export interface MigrationConnection {
  query(sql: string, parameters?: unknown[]): Promise<unknown>;
  startTransaction(): Promise<void>;
  commitTransaction(): Promise<void>;
  rollbackTransaction(): Promise<void>;
}

export interface MigrationOptions {
  baseline: boolean;
}

export interface MigrationResult {
  baselined: string[];
  applied: string[];
}

export async function runMigrations(
  runner: MigrationConnection,
  files: MigrationFile[],
  options: MigrationOptions,
): Promise<MigrationResult> {
  await runner.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_ID]);
  try {
    const result: MigrationResult = { baselined: [], applied: [] };

    if (!(await hasHistoryTable(runner))) {
      await assertCanStart(runner, options);
      await runner.startTransaction();
      try {
        await createHistoryTable(runner);
        if (options.baseline) {
          await ensureBaselineExtensions(runner, files[0]);
          await recordMigration(runner, files[0]);
          result.baselined.push(files[0].name);
        }
        await runner.commitTransaction();
      } catch (error) {
        await runner.rollbackTransaction();
        throw error;
      }
    } else if (options.baseline) {
      throw new Error(
        '--baseline only applies to a database that has no migration history.',
      );
    }

    const history = await readHistory(runner);
    assertUnchanged(files, history);

    for (const file of files.filter(({ name }) => !history.has(name))) {
      await applyMigration(runner, file);
      result.applied.push(file.name);
    }
    return result;
  } finally {
    await runner.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_ID]);
  }
}

async function hasHistoryTable(runner: MigrationConnection): Promise<boolean> {
  const rows = (await runner.query('SELECT to_regclass($1) AS "table"', [
    HISTORY_TABLE,
  ])) as Array<{ table: string | null }>;
  return rows[0].table !== null;
}

async function assertCanStart(
  runner: MigrationConnection,
  options: MigrationOptions,
): Promise<void> {
  const rows = (await runner.query(
    'SELECT count(*)::int AS count FROM pg_tables WHERE schemaname = current_schema()',
  )) as Array<{ count: number }>;
  const hasTables = rows[0].count > 0;

  if (hasTables && !options.baseline) {
    throw new Error(
      [
        'The database already has tables but no migration history. Nothing was changed.',
        '- Local database without data to keep: drop it, create it again, then run "pnpm db:migrate".',
        '- Database with data to keep: compare its tables with the entities, then run "pnpm db:migrate --baseline" to mark the first migration as applied.',
      ].join('\n'),
    );
  }
  if (!hasTables && options.baseline) {
    throw new Error(
      'The database is empty. Run "pnpm db:migrate" without --baseline.',
    );
  }
}

async function createHistoryTable(runner: MigrationConnection): Promise<void> {
  await runner.query(
    `CREATE TABLE ${HISTORY_TABLE} (
      name varchar(255) PRIMARY KEY,
      checksum char(64) NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`,
  );
}

async function readHistory(
  runner: MigrationConnection,
): Promise<Map<string, string>> {
  const rows = (await runner.query(
    `SELECT name, checksum FROM ${HISTORY_TABLE}`,
  )) as Array<{ name: string; checksum: string }>;
  return new Map(rows.map((row) => [row.name, row.checksum]));
}

function assertUnchanged(
  files: MigrationFile[],
  history: Map<string, string>,
): void {
  const changed = files.filter(
    ({ name, checksum }) => history.has(name) && history.get(name) !== checksum,
  );
  if (changed.length > 0) {
    throw new Error(
      `Applied migrations must not be edited: ${changed.map(({ name }) => name).join(', ')}. Restore the file and add a new migration instead.`,
    );
  }
}

async function applyMigration(
  runner: MigrationConnection,
  file: MigrationFile,
): Promise<void> {
  await runner.startTransaction();
  try {
    await runner.query(file.sql);
    await recordMigration(runner, file);
    await runner.commitTransaction();
  } catch (error) {
    await runner.rollbackTransaction();
    throw new Error(
      `Migration ${file.name} failed and was rolled back: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

async function recordMigration(
  runner: MigrationConnection,
  file: MigrationFile,
): Promise<void> {
  await runner.query(
    `INSERT INTO ${HISTORY_TABLE} (name, checksum) VALUES ($1, $2)`,
    [file.name, file.checksum],
  );
}
