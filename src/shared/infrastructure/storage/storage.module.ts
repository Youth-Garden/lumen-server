import { Module } from '@nestjs/common';
import { FILE_STORAGE } from '../../application/ports/file-storage';
import type { IFileStorage } from '../../application/ports/file-storage';
import { TypedConfigService } from '../config/typed-config.service';
import { LocalFileStorage } from './local-file-storage';
import { StorageService } from './storage.service';
import { StoredFileRemover } from './stored-file-remover';

@Module({
  providers: [
    TypedConfigService,
    StorageService,
    StoredFileRemover,
    {
      provide: FILE_STORAGE,
      inject: [TypedConfigService, StorageService],
      useFactory: (
        config: TypedConfigService,
        remote: StorageService,
      ): IFileStorage => {
        const { storage, directory } = config.infrastructure.media;
        if (storage === 'remote') return remote;
        const { backendUrl, port } = config.app;
        const publicUrl = backendUrl ?? `http://localhost:${port}`;
        return new LocalFileStorage(directory, publicUrl.replace(/\/+$/, ''));
      },
    },
  ],
  exports: [FILE_STORAGE, StoredFileRemover],
})
export class StorageModule {}
