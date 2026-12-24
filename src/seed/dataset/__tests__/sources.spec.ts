import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fetchSource, LockedSource, sha256, SourceReader } from '../sources';

const content = Buffer.from('word,rank\nbook,1\n');
const source: LockedSource = {
  id: 'list',
  file: 'list.csv',
  url: 'https://example.com/list.csv',
  sha256: sha256(content),
  rows: 100,
};

describe('dataset sources', () => {
  let cacheDir: string;

  beforeEach(() => {
    cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dataset-'));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(cacheDir, { recursive: true });
  });

  it('should save a download when its checksum matches', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(content));

    await fetchSource(source, cacheDir);

    expect(new SourceReader([source], cacheDir).read('list')).toEqual(content);
  });

  it('should stop and save nothing when the checksum is wrong', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('other'));

    await expect(fetchSource(source, cacheDir)).rejects.toThrow('checksum');
    expect(fs.readdirSync(cacheDir)).toEqual([]);
  });

  it('should stop when the download fails', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 503 }));

    await expect(fetchSource(source, cacheDir)).rejects.toThrow('HTTP 503');
  });

  it('should reject a cached file that was changed', () => {
    fs.writeFileSync(path.join(cacheDir, source.file), 'changed');

    expect(() => new SourceReader([source], cacheDir).read('list')).toThrow(
      'checksum',
    );
  });

  it('should reject a row count more than 2% away from the lock', () => {
    const reader = new SourceReader([source], cacheDir);

    expect(() => reader.checkRows('list', 98)).not.toThrow();
    expect(() => reader.checkRows('list', 97)).toThrow('more than 2%');
  });
});
