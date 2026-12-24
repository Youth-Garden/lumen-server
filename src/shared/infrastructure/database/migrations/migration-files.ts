import { createHash } from 'crypto';
import { readdir, readFile } from 'fs/promises';
import * as path from 'path';

const MIGRATION_FILE_PATTERN = /^\d{4}_.+\.sql$/;

export interface MigrationFile {
  name: string;
  sql: string;
  checksum: string;
}

export async function readMigrationFiles(
  directory: string,
): Promise<MigrationFile[]> {
  const names = (await readdir(directory))
    .filter((name) => MIGRATION_FILE_PATTERN.test(name))
    .sort();

  return Promise.all(
    names.map(async (name) => {
      const content = await readFile(path.join(directory, name), 'utf8');
      // Git may check files out with CRLF, which must not change the checksum.
      const sql = content.replace(/\r\n/g, '\n');
      return {
        name,
        sql,
        checksum: createHash('sha256').update(sql).digest('hex'),
      };
    }),
  );
}
