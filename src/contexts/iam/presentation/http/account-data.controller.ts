import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { ConfirmAccountDeletionDto } from '../../application/dtos/account-deletion.dto';
import { AccountDataService } from '../../application/services/account-data.service';

@ApiTags('IAM')
@ApiBearerAuth()
@Controller('iam/me')
export class AccountDataController {
  constructor(private readonly accountData: AccountDataService) {}

  @Get('export')
  @SignedIn()
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Download all personal data as a JSON file' })
  @ApiResponse({ status: 200, description: 'Unwrapped JSON attachment.' })
  @ApiResponse({ status: 429, description: 'At most 3 exports per hour.' })
  async exportData(
    @CurrentUser() userId: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { filename, stream } =
      await this.accountData.createExportStream(userId);
    reply
      .header('Content-Type', 'application/json; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .header('Cache-Control', 'no-store');
    await reply.send(stream);
  }

  @Post('deletion-code')
  @SignedIn()
  @Throttle({ default: { limit: 3, ttl: 600_000 } })
  @ApiOperation({ summary: 'Send a 6-digit account deletion code by email' })
  @ApiResponse({ status: 201 })
  @ApiResponse({ status: 429, description: 'At most 3 codes per 10 minutes.' })
  @ApiResponse({ status: 503, description: 'Email delivery failed.' })
  sendDeletionCode(@CurrentUser() userId: string): Promise<void> {
    return this.accountData.sendDeletionCode(userId);
  }

  @Post('deletion')
  @SignedIn()
  @HttpCode(200)
  @ApiOperation({ summary: 'Permanently delete the signed-in account' })
  @ApiResponse({ status: 200 })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired deletion code.',
  })
  @ApiResponse({ status: 409, description: 'Last active admin cannot delete.' })
  confirmDeletion(
    @CurrentUser() userId: string,
    @Body() dto: ConfirmAccountDeletionDto,
  ): Promise<void> {
    return this.accountData.deleteAccount(userId, dto.code);
  }
}
