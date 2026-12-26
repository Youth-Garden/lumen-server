import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { MediaEx } from '../../domain/exceptions/media.exception';
import { MEDIA_ASSET_REPOSITORY } from '../ports/media-asset.repository';
import type { IMediaAssetRepository } from '../ports/media-asset.repository';
import { MediaDetailResponseDto } from '../responses/media-asset.response.dto';
import { GetMediaQuery } from './get-media.query';

@QueryHandler(GetMediaQuery)
export class GetMediaHandler implements IQueryHandler<
  GetMediaQuery,
  MediaDetailResponseDto
> {
  constructor(
    @Inject(MEDIA_ASSET_REPOSITORY)
    private readonly assetRepository: IMediaAssetRepository,
  ) {}

  async execute({ id }: GetMediaQuery): Promise<MediaDetailResponseDto> {
    const asset = await this.assetRepository.findById(id);
    if (!asset) throw new AppException(MediaEx.NotFound);
    return { ...asset, usages: await this.assetRepository.findUsages(id) };
  }
}
