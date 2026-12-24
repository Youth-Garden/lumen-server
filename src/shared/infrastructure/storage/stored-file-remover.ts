import { Inject, Injectable, Logger } from '@nestjs/common';
import { setTimeout as delay } from 'timers/promises';
import { FILE_STORAGE } from '../../application/ports/file-storage';
import type { IFileStorage } from '../../application/ports/file-storage';

const ATTEMPTS = 3;
const RETRY_DELAY_MS = 200;

@Injectable()
export class StoredFileRemover {
  private readonly logger = new Logger(StoredFileRemover.name);

  constructor(
    @Inject(FILE_STORAGE) private readonly fileStorage: IFileStorage,
  ) {}

  /**
   * Call it after the change that dropped the file was saved. It never throws,
   * because a file that stays behind must not undo that change.
   */
  async remove(key: string): Promise<void> {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        await this.fileStorage.deleteFile(key);
        return;
      } catch {
        if (attempt < ATTEMPTS) await delay(RETRY_DELAY_MS * attempt);
      }
    }
    this.logger.error(`Deleting the stored file ${key} failed`);
  }
}
