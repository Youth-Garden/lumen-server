import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../iam/infrastructure/audit/audit-log.module';
import { MarketingAudienceService } from './application/services/marketing-audience.service';
import { MarketingBroadcastSenderService } from './application/services/marketing-broadcast-sender.service';
import { MarketingService } from './application/services/marketing.service';
import { MarketingBannerStatEntity } from './infrastructure/entities/marketing-banner-stat.entity';
import { MarketingBannerEntity } from './infrastructure/entities/marketing-banner.entity';
import { MarketingBroadcastEntity } from './infrastructure/entities/marketing-broadcast.entity';
import { MarketingCampaignEntity } from './infrastructure/entities/marketing-campaign.entity';
import { AdminMarketingController } from './presentation/http/admin-marketing.controller';
import { LearnerBannerController } from './presentation/http/learner-banner.controller';

@Module({
  imports: [
    AuditLogModule,
    TypeOrmModule.forFeature([
      MarketingCampaignEntity,
      MarketingBannerEntity,
      MarketingBannerStatEntity,
      MarketingBroadcastEntity,
    ]),
  ],
  controllers: [AdminMarketingController, LearnerBannerController],
  providers: [
    MarketingAudienceService,
    MarketingBroadcastSenderService,
    MarketingService,
  ],
})
export class MarketingModule {}
