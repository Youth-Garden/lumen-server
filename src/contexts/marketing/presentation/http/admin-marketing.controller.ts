import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { CreatedEntityResponseDto } from '../../../../shared/presentation/dtos/created-entity.response.dto';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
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
} from '../../application/dtos/marketing.dto';
import {
  AudienceSizeResponseDto,
  MarketingBannerListResponseDto,
  MarketingBannerResponseDto,
  MarketingBroadcastListResponseDto,
  MarketingBroadcastResponseDto,
  MarketingCampaignListResponseDto,
  MarketingCampaignResponseDto,
  MarketingVersionResponseDto,
} from '../../application/responses/marketing.response.dto';
import { MarketingAudienceService } from '../../application/services/marketing-audience.service';
import { MarketingService } from '../../application/services/marketing.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/marketing')
export class AdminMarketingController {
  constructor(
    private readonly marketing: MarketingService,
    private readonly audiences: MarketingAudienceService,
  ) {}

  @Get('audiences')
  @RequireAnyPermission(
    Permission.CAMPAIGN_READ,
    Permission.BANNER_READ,
    Permission.NOTIFICATION_READ,
  )
  @ApiOperation({ summary: 'Get masked audience sizes' })
  @ApiResponse({ status: 200, type: [AudienceSizeResponseDto] })
  getAudiences(): Promise<AudienceSizeResponseDto[]> {
    return this.audiences.getAudienceSizes();
  }

  @Get('campaigns')
  @RequirePermissions(Permission.CAMPAIGN_READ)
  @ApiResponse({ status: 200, type: MarketingCampaignListResponseDto })
  listCampaigns(
    @Query() dto: ListCampaignsDto,
  ): Promise<MarketingCampaignListResponseDto> {
    return this.marketing.listCampaigns(dto);
  }

  @Get('campaigns/:id')
  @RequirePermissions(Permission.CAMPAIGN_READ)
  @ApiResponse({ status: 200, type: MarketingCampaignResponseDto })
  getCampaign(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<MarketingCampaignResponseDto> {
    return this.marketing.getCampaign(id);
  }

  @Post('campaigns')
  @RequirePermissions(Permission.CAMPAIGN_CREATE)
  @ApiResponse({ status: 201, type: CreatedEntityResponseDto })
  async createCampaign(
    @CurrentUser() callerId: string,
    @Body() dto: SaveCampaignDto,
  ): Promise<CreatedEntityResponseDto> {
    return new CreatedEntityResponseDto(
      await this.marketing.createCampaign(callerId, dto),
    );
  }

  @Put('campaigns/:id')
  @RequirePermissions(Permission.CAMPAIGN_UPDATE)
  @ApiResponse({ status: 200, type: MarketingVersionResponseDto })
  async updateCampaign(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: UpdateCampaignDto,
  ): Promise<MarketingVersionResponseDto> {
    return new MarketingVersionResponseDto(
      await this.marketing.updateCampaign(callerId, id, dto),
    );
  }

  @Put('campaigns/:id/status')
  @RequirePermissions(Permission.CAMPAIGN_PUBLISH)
  @ApiResponse({ status: 200, type: MarketingVersionResponseDto })
  async setCampaignStatus(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: SetPublishStatusDto,
  ): Promise<MarketingVersionResponseDto> {
    return new MarketingVersionResponseDto(
      await this.marketing.setCampaignStatus(callerId, id, dto),
    );
  }

  @Delete('campaigns/:id')
  @RequirePermissions(Permission.CAMPAIGN_DELETE)
  @ApiResponse({ status: 200 })
  deleteCampaign(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    return this.marketing.deleteCampaign(id);
  }

  @Get('banners')
  @RequirePermissions(Permission.BANNER_READ)
  @ApiResponse({ status: 200, type: MarketingBannerListResponseDto })
  listBanners(
    @Query() dto: ListBannersDto,
  ): Promise<MarketingBannerListResponseDto> {
    return this.marketing.listBanners(dto);
  }

  @Get('banners/:id')
  @RequirePermissions(Permission.BANNER_READ)
  @ApiResponse({ status: 200, type: MarketingBannerResponseDto })
  getBanner(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<MarketingBannerResponseDto> {
    return this.marketing.getBanner(id);
  }

  @Post('banners')
  @RequirePermissions(Permission.BANNER_CREATE)
  @ApiResponse({ status: 201, type: CreatedEntityResponseDto })
  async createBanner(
    @CurrentUser() callerId: string,
    @Body() dto: SaveBannerDto,
  ): Promise<CreatedEntityResponseDto> {
    return new CreatedEntityResponseDto(
      await this.marketing.createBanner(callerId, dto),
    );
  }

  @Put('banners/:id')
  @RequirePermissions(Permission.BANNER_UPDATE)
  @ApiResponse({ status: 200, type: MarketingVersionResponseDto })
  async updateBanner(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: UpdateBannerDto,
  ): Promise<MarketingVersionResponseDto> {
    return new MarketingVersionResponseDto(
      await this.marketing.updateBanner(callerId, id, dto),
    );
  }

  @Put('banners/:id/status')
  @RequirePermissions(Permission.BANNER_PUBLISH)
  @ApiResponse({ status: 200, type: MarketingVersionResponseDto })
  async setBannerStatus(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: SetPublishStatusDto,
  ): Promise<MarketingVersionResponseDto> {
    return new MarketingVersionResponseDto(
      await this.marketing.setBannerStatus(callerId, id, dto),
    );
  }

  @Delete('banners/:id')
  @RequirePermissions(Permission.BANNER_DELETE)
  @ApiResponse({ status: 200 })
  deleteBanner(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    return this.marketing.deleteBanner(id);
  }

  @Get('broadcasts')
  @RequirePermissions(Permission.NOTIFICATION_READ)
  @ApiResponse({ status: 200, type: MarketingBroadcastListResponseDto })
  listBroadcasts(
    @Query() dto: ListBroadcastsDto,
  ): Promise<MarketingBroadcastListResponseDto> {
    return this.marketing.listBroadcasts(dto);
  }

  @Get('broadcasts/:id')
  @RequirePermissions(Permission.NOTIFICATION_READ)
  @ApiResponse({ status: 200, type: MarketingBroadcastResponseDto })
  getBroadcast(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<MarketingBroadcastResponseDto> {
    return this.marketing.getBroadcast(id);
  }

  @Post('broadcasts')
  @RequirePermissions(Permission.NOTIFICATION_CREATE)
  @ApiResponse({ status: 201, type: CreatedEntityResponseDto })
  async createBroadcast(
    @CurrentUser() callerId: string,
    @Body() dto: SaveBroadcastDto,
  ): Promise<CreatedEntityResponseDto> {
    return new CreatedEntityResponseDto(
      await this.marketing.createBroadcast(callerId, dto),
    );
  }

  @Put('broadcasts/:id')
  @RequirePermissions(Permission.NOTIFICATION_UPDATE)
  @ApiResponse({ status: 200, type: MarketingVersionResponseDto })
  async updateBroadcast(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: UpdateBroadcastDto,
  ): Promise<MarketingVersionResponseDto> {
    return new MarketingVersionResponseDto(
      await this.marketing.updateBroadcast(callerId, id, dto),
    );
  }

  @Delete('broadcasts/:id')
  @RequirePermissions(Permission.NOTIFICATION_DELETE)
  @ApiResponse({ status: 200 })
  deleteBroadcast(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    return this.marketing.deleteBroadcast(id);
  }

  @Post('broadcasts/:id/send')
  @RequirePermissions(Permission.NOTIFICATION_SEND)
  @ApiResponse({ status: 201, type: MarketingVersionResponseDto })
  async sendBroadcast(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: SendBroadcastDto,
  ): Promise<MarketingVersionResponseDto> {
    return new MarketingVersionResponseDto(
      await this.marketing.sendOrScheduleBroadcast(callerId, id, dto),
    );
  }

  @Delete('broadcasts/:id/schedule')
  @RequirePermissions(Permission.NOTIFICATION_SEND)
  @ApiResponse({ status: 200 })
  cancelBroadcastSchedule(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    return this.marketing.cancelScheduledBroadcast(callerId, id);
  }
}
