import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type {
  MediaKind,
  MediaPreset,
  MediaUsageType,
} from '../../domain/enums/media.enum';

export interface NewMediaAsset {
  kind: MediaKind;
  preset: MediaPreset;
  url: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  bytes: number;
  width: number | null;
  height: number | null;
  checksum: string;
}

export interface MediaAsset extends Omit<
  NewMediaAsset,
  'storageKey' | 'checksum'
> {
  id: string;
  createdAt: Date;
  isUsed: boolean;
}

export interface MediaUsage {
  type: MediaUsageType;
  id: string;
  label: I18nString;
}

export type MediaSort = 'createdAt' | '-createdAt' | 'bytes' | '-bytes';

export interface MediaFilter {
  kind?: MediaKind;
  search?: string;
  used?: boolean;
  sort: MediaSort;
  page: number;
  limit: number;
}

export interface IMediaAssetRepository {
  findPage(filter: MediaFilter): Promise<PaginatedResult<MediaAsset>>;
  findById(id: string): Promise<MediaAsset | null>;
  findByChecksum(
    preset: MediaPreset,
    checksum: string,
  ): Promise<MediaAsset | null>;
  /** At most 50. */
  findUsages(id: string): Promise<MediaUsage[]>;
  /** Returns null when the same file with the same preset exists already. */
  create(asset: NewMediaAsset): Promise<MediaAsset | null>;
  /** Returns the storage key of the file that is no longer needed. */
  delete(id: string): Promise<string>;
}

export const MEDIA_ASSET_REPOSITORY = Symbol('MEDIA_ASSET_REPOSITORY');
