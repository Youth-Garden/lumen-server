import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { AppSettingKey } from '../../domain/enums/app-setting-key.enum';
import type { AppSettingValue } from '../../domain/setting-rules';

export class AdminSettingResponseDto {
  @ApiProperty({ enum: AppSettingKey })
  key: AppSettingKey;

  @ApiProperty({ nullable: true })
  value: AppSettingValue;

  @ApiPropertyOptional({ nullable: true })
  updatedAt: Date | null;
}

export class PublicSettingsResponseDto {
  @ApiProperty()
  registrationOpen: boolean;

  @ApiPropertyOptional({ nullable: true })
  supportEmail: string | null;

  @ApiPropertyOptional({ nullable: true })
  maintenanceNotice: I18nString | null;
}
