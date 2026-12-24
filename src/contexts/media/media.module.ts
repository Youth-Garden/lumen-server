import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MEDIA_LIBRARY } from '../../shared/application/ports/media-library';
import { StorageModule } from '../../shared/infrastructure/storage/storage.module';
import { AuditLogModule } from '../iam/infrastructure/audit/audit-log.module';
import { DeleteMediaHandler } from './application/commands/delete-media.handler';
import { UploadMediaHandler } from './application/commands/upload-media.handler';
import { MEDIA_ASSET_REPOSITORY } from './application/ports/media-asset.repository';
import { MEDIA_PROCESSOR } from './application/ports/media-processor';
import { GetMediaHandler } from './application/queries/get-media.handler';
import { ListMediaHandler } from './application/queries/list-media.handler';
import { MediaAssetEntity } from './infrastructure/entities/media-asset.entity';
import { SharpMediaProcessor } from './infrastructure/processing/sharp-media-processor';
import { MediaAssetRepository } from './infrastructure/repositories/media-asset.repository';
import { MediaController } from './presentation/http/media.controller';

@Module({
  imports: [
    CqrsModule,
    StorageModule,
    AuditLogModule,
    TypeOrmModule.forFeature([MediaAssetEntity]),
  ],
  controllers: [MediaController],
  providers: [
    ListMediaHandler,
    GetMediaHandler,
    UploadMediaHandler,
    DeleteMediaHandler,
    MediaAssetRepository,
    { provide: MEDIA_ASSET_REPOSITORY, useExisting: MediaAssetRepository },
    { provide: MEDIA_LIBRARY, useExisting: MediaAssetRepository },
    { provide: MEDIA_PROCESSOR, useClass: SharpMediaProcessor },
  ],
  exports: [MEDIA_LIBRARY],
})
export class MediaModule {}
