import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { StoredFileRemover } from '../../../../shared/infrastructure/storage/stored-file-remover';
import { MEDIA_ASSET_REPOSITORY } from '../ports/media-asset.repository';
import type { IMediaAssetRepository } from '../ports/media-asset.repository';
import { DeleteMediaCommand } from './delete-media.command';

@CommandHandler(DeleteMediaCommand)
export class DeleteMediaHandler implements ICommandHandler<
  DeleteMediaCommand,
  void
> {
  constructor(
    @Inject(MEDIA_ASSET_REPOSITORY)
    private readonly assetRepository: IMediaAssetRepository,
    private readonly fileRemover: StoredFileRemover,
  ) {}

  async execute({ id }: DeleteMediaCommand): Promise<void> {
    await this.fileRemover.remove(await this.assetRepository.delete(id));
  }
}
