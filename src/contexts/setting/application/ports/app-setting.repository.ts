import type { AppSettingKey } from '../../domain/enums/app-setting-key.enum';
import type { AppSettingValue } from '../../domain/setting-rules';
import type {
  AdminSettingResponseDto,
  PublicSettingsResponseDto,
} from '../responses/setting.response.dto';

export interface IAppSettingRepository {
  listAll(): Promise<AdminSettingResponseDto[]>;
  getPublicSettings(): Promise<PublicSettingsResponseDto>;
  isRegistrationOpen(): Promise<boolean>;
  update(
    callerId: string,
    key: AppSettingKey,
    value: AppSettingValue,
  ): Promise<void>;
}

export const APP_SETTING_REPOSITORY = Symbol('APP_SETTING_REPOSITORY');
