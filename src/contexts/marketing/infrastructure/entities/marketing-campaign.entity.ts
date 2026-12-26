import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import {
  MarketingAudience,
  MarketingPublishStatus,
} from '../../domain/enums/marketing.enum';

@Entity('marketing_campaigns')
export class MarketingCampaignEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note: string | null;

  @Column({ type: 'varchar', length: 20 })
  audience: MarketingAudience;

  @Column({ type: 'timestamptz' })
  startsAt: Date;

  @Column({ type: 'timestamptz' })
  endsAt: Date;

  @Column({
    type: 'varchar',
    length: 20,
    default: MarketingPublishStatus.DRAFT,
  })
  status: MarketingPublishStatus;

  @Column({ type: 'int', default: 1 })
  version: number;
}
