import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('marketing_banner_stats')
export class MarketingBannerStatEntity {
  @PrimaryColumn({ type: 'uuid' })
  bannerId: string;

  @PrimaryColumn({ type: 'date' })
  day: string;

  @Column({ type: 'int', default: 0 })
  views: number;

  @Column({ type: 'int', default: 0 })
  clicks: number;
}
