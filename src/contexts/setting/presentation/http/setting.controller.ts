import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { Public } from '../../../../shared/presentation/decorators/public.decorator';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { UpdateSettingDto } from '../../application/dtos/update-setting.dto';
import {
  APP_SETTING_REPOSITORY,
  type IAppSettingRepository,
} from '../../application/ports/app-setting.repository';
import {
  AdminSettingResponseDto,
  PublicSettingsResponseDto,
} from '../../application/responses/setting.response.dto';
import {
  parseSettingKey,
  validateSettingValue,
} from '../../domain/setting-rules';

@Controller()
export class SettingController {
  constructor(
    @Inject(APP_SETTING_REPOSITORY)
    private readonly settings: IAppSettingRepository,
  ) {}

  @Get('admin/settings')
  @ApiTags('Admin')
  @ApiBearerAuth()
  @RequirePermissions(Permission.SETTING_READ)
  @ApiOperation({ summary: 'List all system settings' })
  @ApiResponse({ status: 200, type: [AdminSettingResponseDto] })
  listAdminSettings(): Promise<AdminSettingResponseDto[]> {
    return this.settings.listAll();
  }

  @Put('admin/settings/:key')
  @ApiTags('Admin')
  @ApiBearerAuth()
  @RequirePermissions(Permission.SETTING_UPDATE)
  @ApiOperation({ summary: 'Update a system setting' })
  @ApiResponse({ status: 200 })
  @ApiResponse({ status: 400, description: 'Invalid value for setting.' })
  @ApiResponse({ status: 404, description: 'Unknown setting key.' })
  async updateSetting(
    @CurrentUser() callerId: string,
    @Param('key') rawKey: string,
    @Body() dto: UpdateSettingDto,
  ): Promise<void> {
    const key = parseSettingKey(rawKey);
    const value = validateSettingValue(key, dto.value);
    await this.settings.update(callerId, key, value);
  }

  @Get('settings/public')
  @ApiTags('Settings')
  @Public()
  @ApiOperation({ summary: 'Read public system settings' })
  @ApiResponse({ status: 200, type: PublicSettingsResponseDto })
  getPublicSettings(): Promise<PublicSettingsResponseDto> {
    return this.settings.getPublicSettings();
  }
}
