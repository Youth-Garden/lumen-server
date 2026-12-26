import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { MEDIA_ASSET_REPOSITORY } from '../ports/media-asset.repository';
import type { IMediaAssetRepository } from '../ports/media-asset.repository';
import { MediaListResponseDto } from '../responses/media-asset.response.dto';
import { ListMediaQuery } from './list-media.query';

@QueryHandler(ListMediaQuery)
export class ListMediaHandler implements IQueryHandler<
  ListMediaQuery,
  MediaListResponseDto
> {
  constructor(
    @Inject(MEDIA_ASSET_REPOSITORY)
    private readonly assetRepository: IMediaAssetRepository,
  ) {}

  async execute({ filter }: ListMediaQuery): Promise<MediaListResponseDto> {
    const { items, total } = await this.assetRepository.findPage(filter);
    return new PaginatedResponseDto(items, total, filter.page, filter.limit);
  }
}
