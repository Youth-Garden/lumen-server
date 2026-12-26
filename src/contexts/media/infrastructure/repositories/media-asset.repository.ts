import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository, SelectQueryBuilder } from 'typeorm';
import {
  AUDIT_LOG_WRITER,
  AuditTargetType,
} from '../../../../shared/application/ports/audit-log.writer';
import type { IAuditLogWriter } from '../../../../shared/application/ports/audit-log.writer';
import type { IMediaLibrary } from '../../../../shared/application/ports/media-library';
import { AppException } from '../../../../shared/domain/exceptions';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type {
  IMediaAssetRepository,
  MediaAsset,
  MediaFilter,
  MediaUsage,
  NewMediaAsset,
} from '../../application/ports/media-asset.repository';
import {
  MediaKind,
  MediaPreset,
  MediaUsageType,
} from '../../domain/enums/media.enum';
import { MediaEx } from '../../domain/exceptions/media.exception';
import { MediaAssetEntity } from '../entities/media-asset.entity';

const MAX_USAGES = 50;

/** Private folders are left out, because staff must not learn about them. */
const USAGES = `
  SELECT '${MediaUsageType.WORD}' AS "type", word."id",
    jsonb_build_object('en', word."term") AS "label", used."url"
  FROM "vocab_words" word
  CROSS JOIN LATERAL (
    VALUES (word."imageUrl"), (word."audioUsUrl"), (word."audioUkUrl")
  ) used("url")
  UNION
  SELECT '${MediaUsageType.WORD}', word."id",
    jsonb_build_object('en', word."term"), used."url"
  FROM "vocab_definitions" definition
  JOIN "vocab_words" word ON word."id" = definition."wordId"
  CROSS JOIN LATERAL (
    VALUES (definition."pronunciation"->>'audioUsUrl'),
      (definition."pronunciation"->>'audioUkUrl')
  ) used("url")
  UNION
  SELECT '${MediaUsageType.FOLDER}', folder."id", folder."name", folder."imageUrl"
  FROM "vocab_folders" folder WHERE folder."isSystem"
  UNION
  SELECT '${MediaUsageType.TOPIC}', topic."id", topic."name", topic."imageUrl"
  FROM "vocab_topics" topic
  JOIN "vocab_folders" folder ON folder."id" = topic."folderId"
  WHERE folder."isSystem"
  UNION
  SELECT '${MediaUsageType.BANNER}', banner."id", banner."title", banner."imageUrl"
  FROM "marketing_banners" banner
  WHERE banner."deleted_at" IS NULL AND banner."imageUrl" IS NOT NULL`;

@Injectable()
export class MediaAssetRepository
  implements IMediaAssetRepository, IMediaLibrary
{
  constructor(
    @InjectRepository(MediaAssetEntity)
    private readonly assetRepository: Repository<MediaAssetEntity>,
    @Inject(AUDIT_LOG_WRITER)
    private readonly auditLogWriter: IAuditLogWriter,
  ) {}

  async findPage({
    kind,
    search,
    used,
    sort,
    page,
    limit,
  }: MediaFilter): Promise<PaginatedResult<MediaAsset>> {
    const isDescending = sort.startsWith('-');
    const direction = isDescending ? 'DESC' : 'ASC';
    const query = this.assetRepository
      .createQueryBuilder('asset')
      .orderBy(`asset.${sort.replace('-', '')}`, direction)
      .addOrderBy('asset.id', direction)
      .skip((page - 1) * limit)
      .take(limit);
    if (kind) query.andWhere('asset.kind = :kind', { kind });
    if (search?.trim()) {
      query.andWhere('strpos(lower(asset.fileName), lower(:search)) > 0', {
        search: search.trim().normalize('NFC'),
      });
    }
    if (used !== undefined) filterByUse(query, used);

    const [assets, total] = await query.getManyAndCount();
    return { items: await this.toAssets(assets), total };
  }

  async findById(id: string): Promise<MediaAsset | null> {
    return this.findOneBy({ id });
  }

  async findByChecksum(
    preset: MediaPreset,
    checksum: string,
  ): Promise<MediaAsset | null> {
    return this.findOneBy({ preset, checksum });
  }

  async findUsages(id: string): Promise<MediaUsage[]> {
    const asset = await this.assetRepository.findOneBy({ id });
    if (!asset) return [];
    return selectUsages(this.assetRepository.manager, [asset.url]);
  }

  async create(asset: NewMediaAsset): Promise<MediaAsset | null> {
    return this.assetRepository.manager.transaction(async (manager) => {
      const inserted = await manager
        .createQueryBuilder()
        .insert()
        .into(MediaAssetEntity)
        .values(asset)
        .orIgnore()
        .returning('"id", "created_at" AS "createdAt"')
        .execute();
      const [row] = inserted.raw as { id: string; createdAt: Date }[];
      if (!row) return null;

      await this.auditLogWriter.write(manager, {
        action: 'media.upload',
        targetType: AuditTargetType.MEDIA,
        targetId: row.id,
        targetLabel: asset.fileName,
        before: null,
        after: describeAsset(asset),
      });
      return toAsset({ ...asset, ...row }, false);
    });
  }

  async delete(id: string): Promise<string> {
    return this.assetRepository.manager.transaction(async (manager) => {
      // Waits for edits that are about to use the file, see `requireAssets`.
      const asset = await manager.findOne(MediaAssetEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!asset) throw new AppException(MediaEx.NotFound);
      if ((await selectUsages(manager, [asset.url])).length > 0) {
        throw new AppException(MediaEx.InUse);
      }
      await manager.delete(MediaAssetEntity, { id });
      await this.auditLogWriter.write(manager, {
        action: 'media.delete',
        targetType: AuditTargetType.MEDIA,
        targetId: id,
        targetLabel: asset.fileName,
        before: describeAsset(asset),
        after: null,
      });
      return asset.storageKey;
    });
  }

  async requireAssets(
    manager: EntityManager,
    kind: MediaKind,
    urls: string[],
  ): Promise<void> {
    const wanted = new Set(urls);
    if (wanted.size === 0) return;
    const assets = await manager.find(MediaAssetEntity, {
      select: { id: true, url: true },
      where: { kind, url: In([...wanted]) },
      order: { id: 'ASC' },
      lock: { mode: 'for_key_share' },
    });
    const found = new Set(assets.map(({ url }) => url));
    if ([...wanted].some((url) => !found.has(url))) {
      throw new AppException(MediaEx.NotAllowed);
    }
  }

  private async findOneBy(
    where: Partial<Pick<MediaAssetEntity, 'id' | 'preset' | 'checksum'>>,
  ): Promise<MediaAsset | null> {
    const asset = await this.assetRepository.findOneBy(where);
    if (!asset) return null;
    const [result] = await this.toAssets([asset]);
    return result;
  }

  private async toAssets(assets: MediaAssetEntity[]): Promise<MediaAsset[]> {
    if (assets.length === 0) return [];
    const rows = await this.assetRepository.manager.query<{ url: string }[]>(
      `SELECT DISTINCT "url" FROM (${USAGES}) usage WHERE "url" = ANY($1)`,
      [assets.map(({ url }) => url)],
    );
    const usedUrls = new Set(rows.map(({ url }) => url));
    return assets.map((asset) => toAsset(asset, usedUrls.has(asset.url)));
  }
}

function filterByUse(
  query: SelectQueryBuilder<MediaAssetEntity>,
  used: boolean,
): void {
  query.andWhere(
    `${used ? '' : 'NOT '}EXISTS (SELECT 1 FROM (${USAGES}) usage WHERE usage."url" = asset.url)`,
  );
}

async function selectUsages(
  manager: EntityManager,
  urls: string[],
): Promise<MediaUsage[]> {
  return manager.query<
    { type: MediaUsageType; id: string; label: I18nString }[]
  >(
    `SELECT "type", "id", "label" FROM (${USAGES}) usage
     WHERE "url" = ANY($1)
     GROUP BY "type", "id", "label" ORDER BY "type", "id" LIMIT ${MAX_USAGES}`,
    [urls],
  );
}

/** Leaves out the storage key and the checksum. */
function toAsset(
  asset: NewMediaAsset & Pick<MediaAsset, 'id' | 'createdAt'>,
  isUsed: boolean,
): MediaAsset {
  return {
    id: asset.id,
    kind: asset.kind,
    preset: asset.preset,
    url: asset.url,
    fileName: asset.fileName,
    mimeType: asset.mimeType,
    bytes: asset.bytes,
    width: asset.width,
    height: asset.height,
    createdAt: asset.createdAt,
    isUsed,
  };
}

const describeAsset = ({
  preset,
  mimeType,
  bytes,
}: Pick<NewMediaAsset, 'preset' | 'mimeType' | 'bytes'>) => ({
  preset,
  mimeType,
  bytes,
});
