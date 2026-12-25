import type { DataSourceOptions } from 'typeorm';

type PostgresConnectionOptions = Extract<
  DataSourceOptions,
  { type: 'postgres' }
>;

const SAFE_TIME_ZONE_PATTERN = /^[A-Za-z0-9_/+.-]+$/;

export function resolveServerTimeZone(): string {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return SAFE_TIME_ZONE_PATTERN.test(timeZone) ? timeZone : 'UTC';
}

export function withServerTimeZone<
  T extends Partial<PostgresConnectionOptions>,
>(options: T): T & { type: 'postgres'; extra: Record<string, unknown> } {
  const timeZone = resolveServerTimeZone();
  const existingExtra =
    typeof options.extra === 'object' && options.extra !== null
      ? (options.extra as Record<string, unknown>)
      : {};
  const existingOptions =
    typeof existingExtra.options === 'string' &&
    existingExtra.options.trim().length > 0
      ? `${existingExtra.options.trim()} `
      : '';

  return {
    ...options,
    type: 'postgres',
    extra: {
      ...existingExtra,
      options: `${existingOptions}-c timezone=${timeZone}`,
    },
  };
}
