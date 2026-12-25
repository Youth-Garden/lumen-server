import * as path from 'node:path';
import { DataSource } from 'typeorm';
import { withServerTimeZone } from '../../shared/infrastructure/database/postgres-options';
import type { SeedTarget } from './seed-environment';

const ENTITY_FILES = path.join(
  __dirname,
  '../../contexts/*/infrastructure/entities/*.entity{.ts,.js}',
);

export function createSeedDataSource(target: SeedTarget): DataSource {
  return new DataSource(
    withServerTimeZone({
      url: target.url,
      synchronize: false,
      entities: [ENTITY_FILES],
    }),
  );
}
