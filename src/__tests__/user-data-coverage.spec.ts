import { readdirSync, readFileSync } from 'fs';
import * as path from 'path';
import { USER_DATA_REGISTRY } from '../contexts/iam/domain/user-data-registry';

function findEntityUserColumns(
  directory: string,
  contextsRoot: string,
): Array<{ entityFile: string; column: string }> {
  const found: Array<{ entityFile: string; column: string }> = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...findEntityUserColumns(fullPath, contextsRoot));
    } else if (
      entry.name.endsWith('.entity.ts') &&
      fullPath.replace(/\\/g, '/').includes('/infrastructure/entities/')
    ) {
      const content = readFileSync(fullPath, 'utf8');
      const relative = path
        .relative(contextsRoot, fullPath)
        .replace(/\\/g, '/');
      if (/\buserId\s*[?:]/.test(content)) {
        found.push({ entityFile: relative, column: 'userId' });
      }
      if (/\bauthorId\s*[?:]/.test(content)) {
        found.push({ entityFile: relative, column: 'authorId' });
      }
    }
  }
  return found;
}

describe('User data export and deletion coverage (EXP-03-BE, AC-453)', () => {
  it('should register every entity with a userId or authorId column', () => {
    const contextsRoot = path.resolve(__dirname, '../contexts');
    const discovered = findEntityUserColumns(contextsRoot, contextsRoot)
      .map(({ entityFile, column }) => `${entityFile}:${column}`)
      .sort();
    const registered = USER_DATA_REGISTRY.map(
      ({ entityFile, column }) => `${entityFile}:${column}`,
    ).sort();

    expect(registered).toEqual(discovered);
  });
});
