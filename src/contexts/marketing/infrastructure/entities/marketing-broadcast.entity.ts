import { Column, Entity } from 'typeorm';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import {
  BroadcastStatus,
  MarketingAudience,
} from '../../domain/enums/marketing.enum';

@Entity('marketing_broadcasts')
export class MarketingBroadcastEntity extends BaseEntity {
  @Column({ type: 'uuid', nullable: true })
  campaignId: string | null;

  @Column({ type: 'jsonb' })
  title: I18nString;

  @Column({ type: 'jsonb' })
  body: I18nString;

  @Column({ type: 'varchar', length: 255, nullable: true })
  path: string | null;

  @Column({ type: 'varchar', length: 20 })
  audience: MarketingAudience;

  @Column({ type: 'timestamptz', nullable: true })
  scheduledAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  sentAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  sendingStartedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  recipientCount: number | null;

  @Column({ type: 'varchar', length: 20, default: BroadcastStatus.DRAFT })
  status: BroadcastStatus;

  @Column({ type: 'int', default: 1 })
  version: number;
}
