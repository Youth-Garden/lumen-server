import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { RecordBannerEventDto } from '../../application/dtos/marketing.dto';
import { LearnerBannerResponseDto } from '../../application/responses/marketing.response.dto';
import { MarketingService } from '../../application/services/marketing.service';

@ApiTags('Banners')
@ApiBearerAuth()
@Controller('banners')
export class LearnerBannerController {
  constructor(private readonly marketing: MarketingService) {}

  @Get('active')
  @SignedIn()
  @ApiOperation({
    summary: 'Get the highest-priority active banner for learner',
  })
  @ApiResponse({ status: 200, type: LearnerBannerResponseDto })
  getActiveBanner(
    @CurrentUser() userId: string,
  ): Promise<LearnerBannerResponseDto | null> {
    return this.marketing.getActiveBannerForLearner(userId);
  }

  @Post(':id/events')
  @SignedIn()
  @ApiOperation({ summary: 'Record an anonymous banner view or click' })
  @ApiResponse({ status: 201 })
  @ApiResponse({ status: 404, description: 'Banner is not running.' })
  recordEvent(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: RecordBannerEventDto,
  ): Promise<void> {
    return this.marketing.recordBannerEvent(id, dto.type);
  }
}
