export enum SeedScope {
  CONTENT = 'CONTENT',
  DEMO = 'DEMO',
  RESET = 'RESET',
}

export interface SeedTarget {
  url: string;
  host: string;
  port: string;
  database: string;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const DEFAULT_POSTGRES_PORT = '5432';

export const RESET_CONFIRMATION_FLAG = '--confirm-reset';

export function resolveSeedTarget(
  scope: SeedScope,
  env: NodeJS.ProcessEnv,
  args: string[],
): SeedTarget {
  if (env.NODE_ENV === 'production') {
    throw new Error('Seeding is disabled when NODE_ENV=production.');
  }
  if (scope !== SeedScope.CONTENT && env.NODE_ENV !== 'development') {
    throw new Error(`${scope} seeding requires NODE_ENV=development.`);
  }
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set.');
  }

  const parsed = new URL(env.DATABASE_URL);
  const target: SeedTarget = {
    url: env.DATABASE_URL,
    host: parsed.hostname,
    port: parsed.port || DEFAULT_POSTGRES_PORT,
    database: decodeURIComponent(parsed.pathname.slice(1)),
  };
  // A "host" query parameter overrides the URL host in node-postgres.
  if (!LOCAL_HOSTS.has(target.host) || parsed.searchParams.has('host')) {
    throw new Error('Seeding is only allowed on a local database.');
  }
  if (
    scope === SeedScope.RESET &&
    !args.includes(`${RESET_CONFIRMATION_FLAG}=${target.database}`)
  ) {
    throw new Error(
      `Reset deletes every user and all learning progress. Pass ${RESET_CONFIRMATION_FLAG}=${target.database} to continue.`,
    );
  }
  return target;
}
