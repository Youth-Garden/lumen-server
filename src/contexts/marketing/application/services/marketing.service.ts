import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  AUDIT_LOG_WRITER,
  AuditTargetType,
  type IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { AdminEx, AppException } from '../../../../shared/domain/exceptions';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { SortOrder } from '../../../../shared/presentation/dtos/pagination.dto';
import { toDayInZone } from '../../../../shared/utils';
import {
  BannerEventType,
  BroadcastStatus,
  MarketingAudience,
  MarketingPublishStatus,
} from '../../domain/enums/marketing.enum';
import { MarketingEx } from '../../domain/exceptions/marketing.exception';
import {
  assertBilingualText,
  assertDateRange,
  assertValidLearnerPath,
  assertValidScheduleTime,
  maskMarketingCount,
} from '../../domain/marketing-rules';
import { MarketingBannerStatEntity } from '../../infrastructure/entities/marketing-banner-stat.entity';
import { MarketingBannerEntity } from '../../infrastructure/entities/marketing-banner.entity';
import { MarketingBroadcastEntity } from '../../infrastructure/entities/marketing-broadcast.entity';
import { MarketingCampaignEntity } from '../../infrastructure/entities/marketing-campaign.entity';
import {
  ListBannersDto,
  ListBroadcastsDto,
  ListCampaignsDto,
  SaveBannerDto,
  SaveBroadcastDto,
  SaveCampaignDto,
  SendBroadcastDto,
  SetPublishStatusDto,
  UpdateBannerDto,
  UpdateBroadcastDto,
  UpdateCampaignDto,
} from '../dtos/marketing.dto';
import {
  LearnerBannerResponseDto,
  MarketingBannerListResponseDto,
  MarketingBannerResponseDto,
  MarketingBroadcastListResponseDto,
  MarketingBroadcastResponseDto,
  MarketingCampaignListResponseDto,
  MarketingCampaignResponseDto,
} from '../responses/marketing.response.dto';
import { MarketingAudienceService } from './marketing-audience.service';
import { MarketingBroadcastSenderService } from './marketing-broadcast-sender.service';

const MAX_TITLE = 80;
const MAX_BODY = 300;
const MAX_CTA_LABEL = 30;
const STATS_ZONE = 'Asia/Ho_Chi_Minh';

@Injectable()
export class MarketingService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(MarketingCampaignEntity)
    private readonly campaignRepo: Repository<MarketingCampaignEntity>,
    @InjectRepository(MarketingBannerEntity)
    private readonly bannerRepo: Repository<MarketingBannerEntity>,
    @InjectRepository(MarketingBannerStatEntity)
    private readonly bannerStatRepo: Repository<MarketingBannerStatEntity>,
    @InjectRepository(MarketingBroadcastEntity)
    private readonly broadcastRepo: Repository<MarketingBroadcastEntity>,
    @Inject(AUDIT_LOG_WRITER)
    private readonly auditLogWriter: IAuditLogWriter,
    private readonly audienceService: MarketingAudienceService,
    private readonly broadcastSender: MarketingBroadcastSenderService,
  ) {}

  async listCampaigns(
    dto: ListCampaignsDto,
  ): Promise<MarketingCampaignListResponseDto> {
    const query = this.campaignRepo.createQueryBuilder('c');
    if (dto.search) {
      query.andWhere('c.name ILIKE :search', { search: `%${dto.search}%` });
    }
    if (dto.status && dto.status.length > 0) {
      query.andWhere('c.status IN (:...status)', { status: dto.status });
    }
    const order = dto.sortOrder ?? SortOrder.DESC;
    query.orderBy(
      dto.sort === 'startsAt' ? 'c.startsAt' : 'c.updatedAt',
      order,
    );
    const [items, total] = await query
      .skip((dto.page - 1) * dto.limit)
      .take(dto.limit)
      .getManyAndCount();
    return new PaginatedResponseDto(
      items.map((item) => this.toCampaignDto(item)),
      total,
      dto.page,
      dto.limit,
    );
  }

  async getCampaign(id: string): Promise<MarketingCampaignResponseDto> {
    const item = await this.campaignRepo.findOne({ where: { id } });
    if (!item) throw new AppException(MarketingEx.NotFound);
    return this.toCampaignDto(item);
  }

  async createCampaign(
    callerId: string,
    dto: SaveCampaignDto,
  ): Promise<string> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    assertDateRange(startsAt, endsAt);

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingCampaignEntity);
      const saved = await repo.save(
        repo.create({
          name: dto.name,
          note: dto.note ?? null,
          audience: dto.audience,
          startsAt,
          endsAt,
          status: MarketingPublishStatus.DRAFT,
          version: 1,
          createdBy: callerId,
          updatedBy: callerId,
        }),
      );
      await this.auditLogWriter.write(manager, {
        action: Permission.CAMPAIGN_CREATE,
        targetType: AuditTargetType.CAMPAIGN,
        targetId: saved.id,
        targetLabel: saved.name,
        before: null,
        after: { name: saved.name, audience: saved.audience },
      });
      return saved.id;
    });
  }

  async updateCampaign(
    callerId: string,
    id: string,
    dto: UpdateCampaignDto,
  ): Promise<number> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    assertDateRange(startsAt, endsAt);

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingCampaignEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.version !== dto.version) {
        throw new AppException(AdminEx.VersionConflict);
      }

      const before = {
        name: entity.name,
        audience: entity.audience,
        startsAt: entity.startsAt,
        endsAt: entity.endsAt,
      };
      entity.name = dto.name;
      entity.note = dto.note ?? null;
      entity.audience = dto.audience;
      entity.startsAt = startsAt;
      entity.endsAt = endsAt;
      entity.version += 1;
      entity.updatedBy = callerId;
      await repo.save(entity);

      await manager
        .getRepository(MarketingBannerEntity)
        .update({ campaignId: entity.id }, { audience: entity.audience });
      await manager.getRepository(MarketingBroadcastEntity).update(
        {
          campaignId: entity.id,
          status: In([BroadcastStatus.DRAFT, BroadcastStatus.SCHEDULED]),
        },
        { audience: entity.audience },
      );

      await this.auditLogWriter.write(manager, {
        action: Permission.CAMPAIGN_UPDATE,
        targetType: AuditTargetType.CAMPAIGN,
        targetId: entity.id,
        targetLabel: entity.name,
        before,
        after: {
          name: entity.name,
          audience: entity.audience,
          startsAt: entity.startsAt,
          endsAt: entity.endsAt,
        },
      });
      return entity.version;
    });
  }

  async setCampaignStatus(
    callerId: string,
    id: string,
    dto: SetPublishStatusDto,
  ): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingCampaignEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.version !== dto.version) {
        throw new AppException(AdminEx.VersionConflict);
      }
      if (
        entity.status === MarketingPublishStatus.DRAFT &&
        dto.status === MarketingPublishStatus.PAUSED
      ) {
        throw new AppException(MarketingEx.InvalidState);
      }

      const previousStatus = entity.status;
      entity.status = dto.status;
      entity.version += 1;
      entity.updatedBy = callerId;
      await repo.save(entity);

      await this.auditLogWriter.write(manager, {
        action: Permission.CAMPAIGN_PUBLISH,
        targetType: AuditTargetType.CAMPAIGN,
        targetId: entity.id,
        targetLabel: entity.name,
        before: { status: previousStatus },
        after: { status: entity.status },
      });
      return entity.version;
    });
  }

  async deleteCampaign(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingCampaignEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.status !== MarketingPublishStatus.DRAFT) {
        throw new AppException(MarketingEx.InvalidState);
      }

      const [bannerCount, broadcastCount] = await Promise.all([
        manager
          .getRepository(MarketingBannerEntity)
          .countBy({ campaignId: id }),
        manager
          .getRepository(MarketingBroadcastEntity)
          .countBy({ campaignId: id }),
      ]);
      if (bannerCount > 0 || broadcastCount > 0) {
        throw new AppException(MarketingEx.CampaignNotEmpty);
      }

      await repo.remove(entity);
      await this.auditLogWriter.write(manager, {
        action: Permission.CAMPAIGN_DELETE,
        targetType: AuditTargetType.CAMPAIGN,
        targetId: id,
        targetLabel: entity.name,
        before: { name: entity.name, status: entity.status },
        after: null,
      });
    });
  }

  async listBanners(
    dto: ListBannersDto,
  ): Promise<MarketingBannerListResponseDto> {
    const query = this.bannerRepo.createQueryBuilder('b');
    if (dto.search) {
      query.andWhere(
        `(b.title->>'en' ILIKE :search OR b.title->>'vi' ILIKE :search)`,
        { search: `%${dto.search}%` },
      );
    }
    if (dto.status && dto.status.length > 0) {
      query.andWhere('b.status IN (:...status)', { status: dto.status });
    }
    if (dto.campaignId) {
      query.andWhere('b.campaignId = :campaignId', {
        campaignId: dto.campaignId,
      });
    }
    const order = dto.sortOrder ?? SortOrder.DESC;
    query.orderBy(
      dto.sort === 'startsAt' ? 'b.startsAt' : 'b.updatedAt',
      order,
    );

    const [items, total] = await query
      .skip((dto.page - 1) * dto.limit)
      .take(dto.limit)
      .getManyAndCount();
    const mapped = await this.toBannerDtos(items);
    return new PaginatedResponseDto(mapped, total, dto.page, dto.limit);
  }

  async getBanner(id: string): Promise<MarketingBannerResponseDto> {
    const item = await this.bannerRepo.findOne({ where: { id } });
    if (!item) throw new AppException(MarketingEx.NotFound);
    const [mapped] = await this.toBannerDtos([item]);
    return mapped;
  }

  async createBanner(callerId: string, dto: SaveBannerDto): Promise<string> {
    const title = assertBilingualText(dto.title, 'title', MAX_TITLE);
    const body = assertBilingualText(dto.body, 'body', MAX_BODY);
    const ctaLabel = assertBilingualText(
      dto.ctaLabel,
      'ctaLabel',
      MAX_CTA_LABEL,
    );
    const ctaPath = assertValidLearnerPath(dto.ctaPath, 'ctaPath');
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    assertDateRange(startsAt, endsAt);

    return this.dataSource.transaction(async (manager) => {
      const audience = await this.resolveAudience(
        manager,
        dto.campaignId ?? null,
        dto.audience,
      );
      const repo = manager.getRepository(MarketingBannerEntity);
      const saved = await repo.save(
        repo.create({
          campaignId: dto.campaignId ?? null,
          title,
          body,
          ctaLabel,
          ctaPath,
          imageUrl: dto.imageUrl ?? null,
          audience,
          startsAt,
          endsAt,
          priority: dto.priority,
          status: MarketingPublishStatus.DRAFT,
          version: 1,
          createdBy: callerId,
          updatedBy: callerId,
        }),
      );
      await this.auditLogWriter.write(manager, {
        action: Permission.BANNER_CREATE,
        targetType: AuditTargetType.BANNER,
        targetId: saved.id,
        before: null,
        after: { ctaPath: saved.ctaPath, audience: saved.audience },
      });
      return saved.id;
    });
  }

  async updateBanner(
    callerId: string,
    id: string,
    dto: UpdateBannerDto,
  ): Promise<number> {
    const title = assertBilingualText(dto.title, 'title', MAX_TITLE);
    const body = assertBilingualText(dto.body, 'body', MAX_BODY);
    const ctaLabel = assertBilingualText(
      dto.ctaLabel,
      'ctaLabel',
      MAX_CTA_LABEL,
    );
    const ctaPath = assertValidLearnerPath(dto.ctaPath, 'ctaPath');
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    assertDateRange(startsAt, endsAt);

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingBannerEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.version !== dto.version) {
        throw new AppException(AdminEx.VersionConflict);
      }
      const audience = await this.resolveAudience(
        manager,
        dto.campaignId ?? null,
        dto.audience,
      );
      const before = {
        ctaPath: entity.ctaPath,
        audience: entity.audience,
        priority: entity.priority,
      };
      entity.campaignId = dto.campaignId ?? null;
      entity.title = title;
      entity.body = body;
      entity.ctaLabel = ctaLabel;
      entity.ctaPath = ctaPath;
      entity.imageUrl = dto.imageUrl ?? null;
      entity.audience = audience;
      entity.startsAt = startsAt;
      entity.endsAt = endsAt;
      entity.priority = dto.priority;
      entity.version += 1;
      entity.updatedBy = callerId;
      await repo.save(entity);

      await this.auditLogWriter.write(manager, {
        action: Permission.BANNER_UPDATE,
        targetType: AuditTargetType.BANNER,
        targetId: entity.id,
        before,
        after: {
          ctaPath: entity.ctaPath,
          audience: entity.audience,
          priority: entity.priority,
        },
      });
      return entity.version;
    });
  }

  async setBannerStatus(
    callerId: string,
    id: string,
    dto: SetPublishStatusDto,
  ): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingBannerEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.version !== dto.version) {
        throw new AppException(AdminEx.VersionConflict);
      }
      if (
        entity.status === MarketingPublishStatus.DRAFT &&
        dto.status === MarketingPublishStatus.PAUSED
      ) {
        throw new AppException(MarketingEx.InvalidState);
      }

      const previousStatus = entity.status;
      entity.status = dto.status;
      entity.version += 1;
      entity.updatedBy = callerId;
      await repo.save(entity);

      await this.auditLogWriter.write(manager, {
        action: Permission.BANNER_PUBLISH,
        targetType: AuditTargetType.BANNER,
        targetId: entity.id,
        before: { status: previousStatus },
        after: { status: entity.status },
      });
      return entity.version;
    });
  }

  async deleteBanner(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingBannerEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.status !== MarketingPublishStatus.DRAFT) {
        throw new AppException(MarketingEx.InvalidState);
      }
      await repo.remove(entity);
      await this.auditLogWriter.write(manager, {
        action: Permission.BANNER_DELETE,
        targetType: AuditTargetType.BANNER,
        targetId: id,
        before: { status: entity.status },
        after: null,
      });
    });
  }

  async listBroadcasts(
    dto: ListBroadcastsDto,
  ): Promise<MarketingBroadcastListResponseDto> {
    const query = this.broadcastRepo.createQueryBuilder('n');
    if (dto.search) {
      query.andWhere(
        `(n.title->>'en' ILIKE :search OR n.title->>'vi' ILIKE :search)`,
        { search: `%${dto.search}%` },
      );
    }
    if (dto.status && dto.status.length > 0) {
      query.andWhere('n.status IN (:...status)', { status: dto.status });
    }
    if (dto.campaignId) {
      query.andWhere('n.campaignId = :campaignId', {
        campaignId: dto.campaignId,
      });
    }
    const order = dto.sortOrder ?? SortOrder.DESC;
    query.orderBy(
      dto.sort === 'scheduledAt' ? 'n.scheduledAt' : 'n.updatedAt',
      order,
      'NULLS LAST',
    );
    const [items, total] = await query
      .skip((dto.page - 1) * dto.limit)
      .take(dto.limit)
      .getManyAndCount();
    return new PaginatedResponseDto(
      items.map((item) => this.toBroadcastDto(item)),
      total,
      dto.page,
      dto.limit,
    );
  }

  async getBroadcast(id: string): Promise<MarketingBroadcastResponseDto> {
    const item = await this.broadcastRepo.findOne({ where: { id } });
    if (!item) throw new AppException(MarketingEx.NotFound);
    return this.toBroadcastDto(item);
  }

  async createBroadcast(
    callerId: string,
    dto: SaveBroadcastDto,
  ): Promise<string> {
    const title = assertBilingualText(dto.title, 'title', MAX_TITLE);
    const body = assertBilingualText(dto.body, 'body', MAX_BODY);
    const path = dto.path ? assertValidLearnerPath(dto.path, 'path') : null;

    return this.dataSource.transaction(async (manager) => {
      const audience = await this.resolveAudience(
        manager,
        dto.campaignId ?? null,
        dto.audience,
      );
      const repo = manager.getRepository(MarketingBroadcastEntity);
      const saved = await repo.save(
        repo.create({
          campaignId: dto.campaignId ?? null,
          title,
          body,
          path,
          audience,
          status: BroadcastStatus.DRAFT,
          version: 1,
          createdBy: callerId,
          updatedBy: callerId,
        }),
      );
      await this.auditLogWriter.write(manager, {
        action: Permission.NOTIFICATION_CREATE,
        targetType: AuditTargetType.BROADCAST,
        targetId: saved.id,
        before: null,
        after: { audience: saved.audience, path: saved.path },
      });
      return saved.id;
    });
  }

  async updateBroadcast(
    callerId: string,
    id: string,
    dto: UpdateBroadcastDto,
  ): Promise<number> {
    const title = assertBilingualText(dto.title, 'title', MAX_TITLE);
    const body = assertBilingualText(dto.body, 'body', MAX_BODY);
    const path = dto.path ? assertValidLearnerPath(dto.path, 'path') : null;

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingBroadcastEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.version !== dto.version) {
        throw new AppException(AdminEx.VersionConflict);
      }
      if (
        entity.status === BroadcastStatus.SENDING ||
        entity.status === BroadcastStatus.SENT
      ) {
        throw new AppException(MarketingEx.InvalidState);
      }
      const audience = await this.resolveAudience(
        manager,
        dto.campaignId ?? null,
        dto.audience,
      );
      const before = { audience: entity.audience, path: entity.path };
      entity.campaignId = dto.campaignId ?? null;
      entity.title = title;
      entity.body = body;
      entity.path = path;
      entity.audience = audience;
      entity.version += 1;
      entity.updatedBy = callerId;
      await repo.save(entity);

      await this.auditLogWriter.write(manager, {
        action: Permission.NOTIFICATION_UPDATE,
        targetType: AuditTargetType.BROADCAST,
        targetId: entity.id,
        before,
        after: { audience: entity.audience, path: entity.path },
      });
      return entity.version;
    });
  }

  async deleteBroadcast(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingBroadcastEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.status !== BroadcastStatus.DRAFT) {
        throw new AppException(MarketingEx.InvalidState);
      }
      await repo.remove(entity);
      await this.auditLogWriter.write(manager, {
        action: Permission.NOTIFICATION_DELETE,
        targetType: AuditTargetType.BROADCAST,
        targetId: id,
        before: { status: entity.status },
        after: null,
      });
    });
  }

  async sendOrScheduleBroadcast(
    callerId: string,
    id: string,
    dto: SendBroadcastDto,
  ): Promise<number> {
    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt) assertValidScheduleTime(scheduledAt);

    const version = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingBroadcastEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.version !== dto.version) {
        throw new AppException(AdminEx.VersionConflict);
      }
      if (entity.status !== BroadcastStatus.DRAFT) {
        throw new AppException(MarketingEx.InvalidState);
      }

      entity.scheduledAt = scheduledAt;
      entity.status = scheduledAt
        ? BroadcastStatus.SCHEDULED
        : BroadcastStatus.DRAFT;
      entity.version += 1;
      entity.updatedBy = callerId;
      await repo.save(entity);

      await this.auditLogWriter.write(manager, {
        action: Permission.NOTIFICATION_SEND,
        targetType: AuditTargetType.BROADCAST,
        targetId: entity.id,
        before: { status: BroadcastStatus.DRAFT },
        after: {
          status: scheduledAt
            ? BroadcastStatus.SCHEDULED
            : BroadcastStatus.SENDING,
          scheduledAt,
        },
      });
      return entity.version;
    });

    if (!scheduledAt) {
      await this.broadcastSender.deliverBroadcast(id, false);
    }
    return version;
  }

  async cancelScheduledBroadcast(callerId: string, id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MarketingBroadcastEntity);
      const entity = await repo.findOne({ where: { id } });
      if (!entity) throw new AppException(MarketingEx.NotFound);
      if (entity.status !== BroadcastStatus.SCHEDULED) {
        throw new AppException(MarketingEx.InvalidState);
      }
      entity.status = BroadcastStatus.DRAFT;
      entity.scheduledAt = null;
      entity.version += 1;
      entity.updatedBy = callerId;
      await repo.save(entity);

      await this.auditLogWriter.write(manager, {
        action: Permission.NOTIFICATION_SEND,
        targetType: AuditTargetType.BROADCAST,
        targetId: entity.id,
        before: { status: BroadcastStatus.SCHEDULED },
        after: { status: BroadcastStatus.DRAFT },
      });
    });
  }

  async getActiveBannerForLearner(
    userId: string,
  ): Promise<LearnerBannerResponseDto | null> {
    const candidates = await this.bannerRepo
      .createQueryBuilder('b')
      .leftJoin(MarketingCampaignEntity, 'c', 'c.id = b.campaignId')
      .where('b.status = :published', {
        published: MarketingPublishStatus.PUBLISHED,
      })
      .andWhere('b.startsAt <= now() AND b.endsAt >= now()')
      .andWhere(
        '(b.campaignId IS NULL OR (c.status = :published AND c.startsAt <= now() AND c.endsAt >= now()))',
        { published: MarketingPublishStatus.PUBLISHED },
      )
      .orderBy('b.priority', 'DESC')
      .addOrderBy('b.startsAt', 'DESC')
      .getMany();

    for (const banner of candidates) {
      if (await this.audienceService.matchesAudience(userId, banner.audience)) {
        return {
          id: banner.id,
          title: banner.title,
          body: banner.body,
          ctaLabel: banner.ctaLabel,
          ctaPath: banner.ctaPath,
          imageUrl: banner.imageUrl,
        };
      }
    }
    return null;
  }

  async recordBannerEvent(
    bannerId: string,
    type: BannerEventType,
  ): Promise<void> {
    const running = await this.bannerRepo
      .createQueryBuilder('b')
      .leftJoin(MarketingCampaignEntity, 'c', 'c.id = b.campaignId')
      .where('b.id = :bannerId', { bannerId })
      .andWhere('b.status = :published', {
        published: MarketingPublishStatus.PUBLISHED,
      })
      .andWhere('b.startsAt <= now() AND b.endsAt >= now()')
      .andWhere(
        '(b.campaignId IS NULL OR (c.status = :published AND c.startsAt <= now() AND c.endsAt >= now()))',
        { published: MarketingPublishStatus.PUBLISHED },
      )
      .getOne();

    if (!running) throw new AppException(MarketingEx.NotFound);

    const day = toDayInZone(new Date(), STATS_ZONE);
    const column = type === BannerEventType.VIEW ? 'views' : 'clicks';
    await this.dataSource.query(
      `INSERT INTO "marketing_banner_stats" ("bannerId", "day", "views", "clicks")
       VALUES ($1, $2::date, $3, $4)
       ON CONFLICT ("bannerId", "day")
       DO UPDATE SET "${column}" = "marketing_banner_stats"."${column}" + 1`,
      [
        bannerId,
        day,
        type === BannerEventType.VIEW ? 1 : 0,
        type === BannerEventType.CLICK ? 1 : 0,
      ],
    );
  }

  private async resolveAudience(
    manager: DataSource['manager'],
    campaignId: string | null,
    fallback: MarketingAudience,
  ): Promise<MarketingAudience> {
    if (!campaignId) return fallback;
    const campaign = await manager
      .getRepository(MarketingCampaignEntity)
      .findOne({ where: { id: campaignId } });
    if (!campaign) throw new AppException(MarketingEx.NotFound);
    return campaign.audience;
  }

  private toCampaignDto(
    entity: MarketingCampaignEntity,
  ): MarketingCampaignResponseDto {
    return {
      id: entity.id,
      name: entity.name,
      note: entity.note,
      audience: entity.audience,
      startsAt: entity.startsAt,
      endsAt: entity.endsAt,
      status: entity.status,
      version: entity.version,
      updatedAt: entity.updatedAt,
    };
  }

  private async toBannerDtos(
    entities: MarketingBannerEntity[],
  ): Promise<MarketingBannerResponseDto[]> {
    if (entities.length === 0) return [];
    const stats = await this.bannerStatRepo
      .createQueryBuilder('s')
      .select('s.bannerId', 'bannerId')
      .addSelect('COALESCE(SUM(s.views), 0)::int', 'views')
      .addSelect('COALESCE(SUM(s.clicks), 0)::int', 'clicks')
      .where({ bannerId: In(entities.map(({ id }) => id)) })
      .groupBy('s.bannerId')
      .getRawMany<{ bannerId: string; views: number; clicks: number }>();
    const statsById = new Map(stats.map((row) => [row.bannerId, row]));

    return entities.map((entity) => {
      const totals = statsById.get(entity.id) ?? { views: 0, clicks: 0 };
      return {
        id: entity.id,
        campaignId: entity.campaignId,
        title: entity.title,
        body: entity.body,
        ctaLabel: entity.ctaLabel,
        ctaPath: entity.ctaPath,
        imageUrl: entity.imageUrl,
        audience: entity.audience,
        startsAt: entity.startsAt,
        endsAt: entity.endsAt,
        priority: entity.priority,
        status: entity.status,
        views: maskMarketingCount(totals.views),
        clicks: maskMarketingCount(totals.clicks),
        version: entity.version,
        updatedAt: entity.updatedAt,
      };
    });
  }

  private toBroadcastDto(
    entity: MarketingBroadcastEntity,
  ): MarketingBroadcastResponseDto {
    return {
      id: entity.id,
      campaignId: entity.campaignId,
      title: entity.title,
      body: entity.body,
      path: entity.path,
      audience: entity.audience,
      scheduledAt: entity.scheduledAt,
      sentAt: entity.sentAt,
      recipientCount:
        entity.recipientCount === null
          ? null
          : maskMarketingCount(entity.recipientCount),
      status: entity.status,
      version: entity.version,
      updatedAt: entity.updatedAt,
    };
  }
}
