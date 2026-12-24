import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import * as path from 'path';
import type { IFileStorage } from '../../../application/ports/file-storage';
import { LocalFileStorage } from '../local-file-storage';
import { StorageService } from '../storage.service';
import { StoredFileRemover } from '../stored-file-remover';

describe('LocalFileStorage', () => {
  let directory: string;
  let storage: LocalFileStorage;

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'lumen-storage-'));
    storage = new LocalFileStorage(directory, 'http://localhost:8080');
  });

  afterEach(() => rm(directory, { recursive: true, force: true }));

  it('should store and delete a file', async () => {
    const url = await storage.uploadFile(Buffer.from('a'), 'library/a.webp');

    expect(url).toBe('http://localhost:8080/media/library/a.webp');
    const file = path.join(directory, 'library/a.webp');
    await expect(readFile(file, 'utf8')).resolves.toBe('a');

    await storage.deleteFile('library/a.webp');
    await storage.deleteFile('library/a.webp');
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it.each(['../a.webp', '', 'library/../../a.webp'])(
    'should not leave its directory for the key %p',
    async (key) => {
      await expect(storage.deleteFile(key)).rejects.toThrow('outside');
      await expect(storage.uploadFile(Buffer.from('a'), key)).rejects.toThrow(
        'outside',
      );
    },
  );
});

describe('StorageService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('should delete the file with this key from the bucket', async () => {
    const send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockImplementation(() => undefined);
    const values: Record<string, string> = {
      R2_BUCKET_NAME: 'bucket',
      R2_ENDPOINT: 'http://127.0.0.1:1',
    };
    const service = new StorageService({
      get: (key: string) => values[key] ?? '',
    } as Partial<ConfigService> as ConfigService);

    await service.deleteFile('avatars/a.png');

    const [command] = send.mock.calls[0];
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toEqual({ Bucket: 'bucket', Key: 'avatars/a.png' });
  });
});

describe('StoredFileRemover', () => {
  const deleteFile = jest.fn();
  const remover = new StoredFileRemover({
    deleteFile,
  } as Partial<IFileStorage> as IFileStorage);
  let logError: jest.SpyInstance;

  beforeEach(() => {
    deleteFile.mockReset();
    logError = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
  });

  afterEach(() => jest.restoreAllMocks());

  it('should try again after a failure', async () => {
    deleteFile.mockRejectedValueOnce(new Error('down'));

    await remover.remove('avatars/a.png');

    expect(deleteFile).toHaveBeenCalledTimes(2);
    expect(logError).not.toHaveBeenCalled();
  });

  it('should log only the key after three failures', async () => {
    deleteFile.mockRejectedValue(new Error('https://files.example.com/secret'));

    await remover.remove('avatars/a.png');

    expect(deleteFile).toHaveBeenCalledTimes(3);
    expect(logError.mock.calls).toEqual([
      ['Deleting the stored file avatars/a.png failed'],
    ]);
  });
});
