import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import {
  BroadcastStatus,
  MarketingAudience,
  MarketingPublishStatus,
} from '../../domain/enums/marketing.enum';

export class MarketingCountDto {
  @ApiProperty({ nullable: true })
  value: number | null;

  @ApiProperty()
  isSmall: boolean;
}

export class AudienceSizeResponseDto {
  @ApiProperty({ enum: MarketingAudience })
  audience: MarketingAudience;

  @ApiProperty({ nullable: true })
  size: number | null;

  @ApiProperty()
  isSmall: boolean;
}

export class MarketingCampaignResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional({ nullable: true })
  note: string | null;

  @ApiProperty({ enum: MarketingAudience })
  audience: MarketingAudience;

  @ApiProperty()
  startsAt: Date;

  @ApiProperty()
  endsAt: Date;

  @ApiProperty({ enum: MarketingPublishStatus })
  status: MarketingPublishStatus;

  @ApiProperty()
  version: number;

  @ApiProperty()
  updatedAt: Date;
}

export class MarketingCampaignListResponseDto extends PaginatedResponseDto<MarketingCampaignResponseDto> {
  @ApiProperty({ type: [MarketingCampaignResponseDto] })
  declare items: MarketingCampaignResponseDto[];
}

export class MarketingBannerResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional({ nullable: true })
  campaignId: string | null;

  @ApiProperty()
  title: I18nString;

  @ApiProperty()
  body: I18nString;

  @ApiProperty()
  ctaLabel: I18nString;

  @ApiProperty()
  ctaPath: string;

  @ApiPropertyOptional({ nullable: true })
  imageUrl: string | null;

  @ApiProperty({ enum: MarketingAudience })
  audience: MarketingAudience;

  @ApiProperty()
  startsAt: Date;

  @ApiProperty()
  endsAt: Date;

  @ApiProperty()
  priority: number;

  @ApiProperty({ enum: MarketingPublishStatus })
  status: MarketingPublishStatus;

  @ApiProperty({ type: MarketingCountDto })
  views: MarketingCountDto;

  @ApiProperty({ type: MarketingCountDto })
  clicks: MarketingCountDto;

  @ApiProperty()
  version: number;

  @ApiProperty()
  updatedAt: Date;
}

export class MarketingBannerListResponseDto extends PaginatedResponseDto<MarketingBannerResponseDto> {
  @ApiProperty({ type: [MarketingBannerResponseDto] })
  declare items: MarketingBannerResponseDto[];
}

export class MarketingBroadcastResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional({ nullable: true })
  campaignId: string | null;

  @ApiProperty()
  title: I18nString;

  @ApiProperty()
  body: I18nString;

  @ApiPropertyOptional({ nullable: true })
  path: string | null;

  @ApiProperty({ enum: MarketingAudience })
  audience: MarketingAudience;

  @ApiPropertyOptional({ nullable: true })
  scheduledAt: Date | null;

  @ApiPropertyOptional({ nullable: true })
  sentAt: Date | null;

  @ApiPropertyOptional({ type: MarketingCountDto, nullable: true })
  recipientCount: MarketingCountDto | null;

  @ApiProperty({ enum: BroadcastStatus })
  status: BroadcastStatus;

  @ApiProperty()
  version: number;

  @ApiProperty()
  updatedAt: Date;
}

export class MarketingBroadcastListResponseDto extends PaginatedResponseDto<MarketingBroadcastResponseDto> {
  @ApiProperty({ type: [MarketingBroadcastResponseDto] })
  declare items: MarketingBroadcastResponseDto[];
}

export class LearnerBannerResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: I18nString;

  @ApiProperty()
  body: I18nString;

  @ApiProperty()
  ctaLabel: I18nString;

  @ApiProperty()
  ctaPath: string;

  @ApiPropertyOptional({ nullable: true })
  imageUrl: string | null;
}

export class MarketingVersionResponseDto {
  @ApiProperty()
  version: number;

  constructor(version: number) {
    this.version = version;
  }
}
