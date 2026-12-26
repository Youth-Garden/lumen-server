import { mkdir, rm, writeFile } from 'fs/promises';
import * as path from 'path';
import type { IFileStorage } from '../../application/ports/file-storage';

export const LOCAL_MEDIA_PATH = '/media/';

/** For development: files live on this machine only. */
export class LocalFileStorage implements IFileStorage {
  constructor(
    private readonly directory: string,
    private readonly publicUrl: string,
  ) {}

  async uploadFile(content: Buffer, key: string): Promise<string> {
    const file = this.resolve(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content, { flag: 'wx' });
    return `${this.publicUrl}${LOCAL_MEDIA_PATH}${key}`;
  }

  async deleteFile(key: string): Promise<void> {
    await rm(this.resolve(key), { force: true });
  }

  private resolve(key: string): string {
    const root = path.resolve(this.directory);
    const file = path.resolve(root, key);
    if (!file.startsWith(root + path.sep)) {
      throw new Error('The storage key points outside the media directory');
    }
    return file;
  }
}
