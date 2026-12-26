import { Column, Entity } from 'typeorm';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import {
  MarketingAudience,
  MarketingPublishStatus,
} from '../../domain/enums/marketing.enum';

@Entity('marketing_banners')
export class MarketingBannerEntity extends BaseEntity {
  @Column({ type: 'uuid', nullable: true })
  campaignId: string | null;

  @Column({ type: 'jsonb' })
  title: I18nString;

  @Column({ type: 'jsonb' })
  body: I18nString;

  @Column({ type: 'jsonb' })
  ctaLabel: I18nString;

  @Column({ type: 'varchar', length: 255 })
  ctaPath: string;

  @Column({ type: 'varchar', length: 1024, nullable: true })
  imageUrl: string | null;

  @Column({ type: 'varchar', length: 20 })
  audience: MarketingAudience;

  @Column({ type: 'timestamptz' })
  startsAt: Date;

  @Column({ type: 'timestamptz' })
  endsAt: Date;

  @Column({ type: 'int', default: 50 })
  priority: number;

  @Column({
    type: 'varchar',
    length: 20,
    default: MarketingPublishStatus.DRAFT,
  })
  status: MarketingPublishStatus;

  @Column({ type: 'int', default: 1 })
  version: number;
}
