import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { createHash, randomUUID } from 'crypto';
import { FILE_STORAGE } from '../../../../shared/application/ports/file-storage';
import type { IFileStorage } from '../../../../shared/application/ports/file-storage';
import { AppException, CommonEx } from '../../../../shared/domain/exceptions';
import { describeError } from '../../../../shared/infrastructure/logging/describe-error';
import { StoredFileRemover } from '../../../../shared/infrastructure/storage/stored-file-remover';
import { MediaEx } from '../../domain/exceptions/media.exception';
import { mayUpload, PRESET_RULES } from '../../domain/media-presets';
import { MEDIA_ASSET_REPOSITORY } from '../ports/media-asset.repository';
import type {
  IMediaAssetRepository,
  MediaAsset,
} from '../ports/media-asset.repository';
import { MEDIA_PROCESSOR } from '../ports/media-processor';
import type { IMediaProcessor, ProcessedMedia } from '../ports/media-processor';
import { UploadMediaCommand } from './upload-media.command';

@CommandHandler(UploadMediaCommand)
export class UploadMediaHandler implements ICommandHandler<
  UploadMediaCommand,
  MediaAsset
> {
  private readonly logger = new Logger(UploadMediaHandler.name);

  constructor(
    @Inject(MEDIA_ASSET_REPOSITORY)
    private readonly assetRepository: IMediaAssetRepository,
    @Inject(MEDIA_PROCESSOR) private readonly processor: IMediaProcessor,
    @Inject(FILE_STORAGE) private readonly fileStorage: IFileStorage,
    private readonly fileRemover: StoredFileRemover,
  ) {}

  async execute({
    preset,
    fileName,
    content,
    permissions,
  }: UploadMediaCommand): Promise<MediaAsset> {
    if (!mayUpload(preset, permissions)) {
      throw new AppException(CommonEx.Forbidden);
    }
    const { kind, maxUploadBytes } = PRESET_RULES[preset];
    if (content.length > maxUploadBytes) {
      throw new AppException(MediaEx.TooLarge);
    }
    const checksum = createHash('sha256').update(content).digest('hex');
    const existing = await this.assetRepository.findByChecksum(
      preset,
      checksum,
    );
    if (existing) return existing;

    const { content: stored, ...media } = await this.processor.process(
      preset,
      content,
    );
    const storageKey = `library/${randomUUID()}.${media.extension}`;
    const url = await this.store(storageKey, stored, media.mimeType);

    const created = await this.saveOrRemove(storageKey, () =>
      this.assetRepository.create({
        kind,
        preset,
        url,
        storageKey,
        fileName,
        mimeType: media.mimeType,
        bytes: stored.length,
        width: media.width,
        height: media.height,
        checksum,
      }),
    );
    if (created) return created;

    // Someone else uploaded the same file at the same time.
    const winner = await this.assetRepository.findByChecksum(preset, checksum);
    if (!winner) throw new AppException(MediaEx.StorageFailed);
    return winner;
  }

  private async store(
    key: string,
    content: Buffer,
    mimeType: ProcessedMedia['mimeType'],
  ): Promise<string> {
    try {
      return await this.fileStorage.uploadFile(content, key, mimeType);
    } catch (error) {
      this.logger.error(`Storing the file ${key} failed`, describeError(error));
      throw new AppException(MediaEx.StorageFailed);
    }
  }

  private async saveOrRemove(
    storageKey: string,
    save: () => Promise<MediaAsset | null>,
  ): Promise<MediaAsset | null> {
    let created: MediaAsset | null = null;
    try {
      created = await save();
      return created;
    } finally {
      if (!created) await this.fileRemover.remove(storageKey);
    }
  }
}
