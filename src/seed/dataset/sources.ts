import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DATASET_FILES } from './paths';

export interface LockedSource {
  id: string;
  file: string;
  url: string;
  sha256: string;
  rows: number;
}

const MAX_ROW_DRIFT = 0.02;

export function loadLockedSources(): LockedSource[] {
  const lock = JSON.parse(fs.readFileSync(DATASET_FILES.lock, 'utf8')) as {
    sources: LockedSource[];
  };
  return lock.sources;
}

export function sha256(content: Buffer | string): string {
  return createHash('sha256').update(content).digest('hex');
}

export function verifyChecksum(source: LockedSource, content: Buffer): void {
  const actual = sha256(content);
  if (actual !== source.sha256) {
    throw new Error(
      `${source.file}: checksum ${actual} does not match the locked ${source.sha256}`,
    );
  }
}

export function verifyRowCount(source: LockedSource, rows: number): void {
  if (Math.abs(rows - source.rows) > source.rows * MAX_ROW_DRIFT) {
    throw new Error(
      `${source.file}: ${rows} rows, more than 2% away from the locked ${source.rows}`,
    );
  }
}

export async function fetchSource(
  source: LockedSource,
  cacheDir: string,
): Promise<void> {
  const target = path.join(cacheDir, source.file);
  if (fs.existsSync(target)) {
    verifyChecksum(source, fs.readFileSync(target));
    return;
  }
  const response = await fetch(source.url);
  if (!response.ok) {
    throw new Error(`${source.url}: HTTP ${response.status}`);
  }
  const content = Buffer.from(await response.arrayBuffer());
  verifyChecksum(source, content);
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(target, content);
}

export class SourceReader {
  private readonly byId: Map<string, LockedSource>;

  constructor(
    sources: LockedSource[],
    private readonly cacheDir: string,
  ) {
    this.byId = new Map(sources.map((source) => [source.id, source]));
  }

  read(id: string): Buffer {
    const source = this.find(id);
    const file = path.join(this.cacheDir, source.file);
    if (!fs.existsSync(file)) {
      throw new Error(`${file} is missing. Run "pnpm dataset:fetch" first.`);
    }
    const content = fs.readFileSync(file);
    verifyChecksum(source, content);
    return content;
  }

  checkRows(id: string, rows: number): void {
    verifyRowCount(this.find(id), rows);
  }

  private find(id: string): LockedSource {
    const source = this.byId.get(id);
    if (!source) throw new Error(`Source "${id}" is not in the lock file`);
    return source;
  }
}
