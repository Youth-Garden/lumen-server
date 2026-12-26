import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { Public } from '../../../../shared/presentation/decorators/public.decorator';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { UpdateReminderSettingsDto } from '../../application/dtos/update-reminder-settings.dto';
import { ReminderSettingsResponseDto } from '../../application/responses/reminder-settings.response.dto';
import { ReminderService } from '../../application/services/reminder.service';

@ApiTags('Reminders')
@Controller('reminders')
export class ReminderController {
  constructor(private readonly reminderService: ReminderService) {}

  @Get('settings')
  @SignedIn()
  @ApiOperation({ summary: 'Get reminder settings' })
  @ApiResponse({ type: ReminderSettingsResponseDto, status: 200 })
  getSettings(
    @CurrentUser() userId: string,
  ): Promise<ReminderSettingsResponseDto> {
    return this.reminderService.getSettings(userId);
  }

  @Put('settings')
  @SignedIn()
  @ApiOperation({ summary: 'Update reminder settings' })
  @ApiResponse({ type: ReminderSettingsResponseDto, status: 200 })
  @ApiResponse({ status: 400, description: 'Invalid reminder settings.' })
  async updateSettings(
    @CurrentUser() userId: string,
    @Body() dto: UpdateReminderSettingsDto,
  ): Promise<ReminderSettingsResponseDto> {
    try {
      return await this.reminderService.updateSettings(userId, dto);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Invalid reminder settings';
      throw new BadRequestException(message);
    }
  }

  @Post('unsubscribe')
  @Public()
  @ApiOperation({ summary: 'Turn off email reminders without signing in' })
  @ApiResponse({ status: 200 })
  async unsubscribe(@Query('token') token: string | undefined): Promise<void> {
    await this.reminderService.unsubscribe(token ?? '');
  }
}
