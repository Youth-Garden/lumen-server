import { ApiProperty } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import {
  MediaKind,
  MediaPreset,
  MediaUsageType,
} from '../../domain/enums/media.enum';

export class MediaAssetResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: MediaKind })
  kind: MediaKind;

  @ApiProperty({ enum: MediaPreset })
  preset: MediaPreset;

  @ApiProperty()
  url: string;

  @ApiProperty({ description: 'The original name' })
  fileName: string;

  @ApiProperty({ example: 'image/webp' })
  mimeType: string;

  @ApiProperty()
  bytes: number;

  @ApiProperty({ type: Number, nullable: true })
  width: number | null;

  @ApiProperty({ type: Number, nullable: true })
  height: number | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  isUsed: boolean;
}

export class MediaListResponseDto extends PaginatedResponseDto<MediaAssetResponseDto> {
  @ApiProperty({ type: [MediaAssetResponseDto] })
  declare items: MediaAssetResponseDto[];
}

export class MediaUsageResponseDto {
  @ApiProperty({ enum: MediaUsageType })
  type: MediaUsageType;

  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ type: Object, description: 'A word has only `en`' })
  label: I18nString;
}

export class MediaDetailResponseDto extends MediaAssetResponseDto {
  @ApiProperty({ type: [MediaUsageResponseDto], description: 'At most 50' })
  usages: MediaUsageResponseDto[];
}
