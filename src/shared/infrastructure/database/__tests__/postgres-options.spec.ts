import { readdirSync, readFileSync } from 'fs';
import * as path from 'path';
import { resolveServerTimeZone, withServerTimeZone } from '../postgres-options';

function findDirectConnectionFiles(directory: string): string[] {
  const missing: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      missing.push(...findDirectConnectionFiles(fullPath));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      const content = readFileSync(fullPath, 'utf8');
      const opensConnection =
        /\bnew\s+DataSource\s*\(/.test(content) ||
        /\bTypeOrmModule\.forRoot(?:Async)?\s*\(/.test(content);
      if (opensConnection && !content.includes('withServerTimeZone(')) {
        missing.push(fullPath);
      }
    }
  }
  return missing;
}

describe('withServerTimeZone (BUG-38, AC-596)', () => {
  it('should set Postgres session timezone to the server timezone', () => {
    const serverZone = resolveServerTimeZone();
    const options = withServerTimeZone({
      url: 'postgresql://localhost:5432/lumen',
    });

    expect(options.type).toBe('postgres');
    expect(options.extra.options).toBe(`-c timezone=${serverZone}`);
  });

  it('should preserve existing extra connection options', () => {
    const serverZone = resolveServerTimeZone();
    const options = withServerTimeZone({
      url: 'postgresql://localhost:5432/lumen',
      extra: { max: 5, options: '-c statement_timeout=5000' },
    });

    expect(options.extra).toEqual({
      max: 5,
      options: `-c statement_timeout=5000 -c timezone=${serverZone}`,
    });
  });

  it('should be used by every DataSource and TypeOrmModule.forRoot in src/', () => {
    const srcRoot = path.resolve(__dirname, '../../../..');
    expect(findDirectConnectionFiles(srcRoot)).toEqual([]);
  });
});
