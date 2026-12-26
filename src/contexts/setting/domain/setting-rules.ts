import { isEmail } from 'class-validator';
import { AppException, invalidField } from '../../../shared/domain/exceptions';
import {
  Locale,
  type I18nString,
} from '../../../shared/domain/types/translation.type';
import { APP_SETTING_KEYS, AppSettingKey } from './enums/app-setting-key.enum';
import { SettingEx } from './exceptions/setting.exception';

export type AppSettingValue = boolean | string | I18nString | null;

export interface PublicSettingsValues {
  registrationOpen: boolean;
  supportEmail: string | null;
  maintenanceNotice: I18nString | null;
}

export const DEFAULT_PUBLIC_SETTINGS: Readonly<PublicSettingsValues> = {
  registrationOpen: true,
  supportEmail: null,
  maintenanceNotice: null,
};

const MAX_SUPPORT_EMAIL_LENGTH = 255;
const MAX_NOTICE_LENGTH = 200;

export function parseSettingKey(rawKey: string): AppSettingKey {
  if ((APP_SETTING_KEYS as readonly string[]).includes(rawKey)) {
    return rawKey as AppSettingKey;
  }
  throw new AppException(SettingEx.SettingNotFound);
}

export function defaultValueForSetting(key: AppSettingKey): AppSettingValue {
  switch (key) {
    case AppSettingKey.REGISTRATION_OPEN:
      return DEFAULT_PUBLIC_SETTINGS.registrationOpen;
    case AppSettingKey.SUPPORT_EMAIL:
      return DEFAULT_PUBLIC_SETTINGS.supportEmail;
    case AppSettingKey.MAINTENANCE_NOTICE:
      return DEFAULT_PUBLIC_SETTINGS.maintenanceNotice;
  }
}

export function validateSettingValue(
  key: AppSettingKey,
  value: unknown,
): AppSettingValue {
  switch (key) {
    case AppSettingKey.REGISTRATION_OPEN: {
      if (typeof value !== 'boolean') {
        throw invalidField('must be a boolean', 'value');
      }
      return value;
    }
    case AppSettingKey.SUPPORT_EMAIL: {
      if (value === null) return null;
      if (typeof value !== 'string') {
        throw invalidField('must be an email address or null', 'value');
      }
      const trimmed = value.trim();
      if (
        trimmed.length === 0 ||
        trimmed.length > MAX_SUPPORT_EMAIL_LENGTH ||
        !isEmail(trimmed)
      ) {
        throw invalidField('must be a valid email address', 'value');
      }
      return trimmed;
    }
    case AppSettingKey.MAINTENANCE_NOTICE: {
      if (value === null) return null;
      if (typeof value !== 'object' || Array.isArray(value)) {
        throw invalidField(
          'must be an object with en and vi, or null',
          'value',
        );
      }
      const record = value as Record<string, unknown>;
      const keys = Object.keys(record);
      const allowed = new Set<string>([Locale.EN, Locale.VI]);
      if (keys.some((k) => !allowed.has(k))) {
        throw invalidField('only en and vi languages are allowed', 'value');
      }
      const rawEn = record[Locale.EN];
      const rawVi = record[Locale.VI];
      if (typeof rawEn !== 'string' || typeof rawVi !== 'string') {
        throw invalidField(
          'both en and vi texts are required when setting a notice',
          'value',
        );
      }
      const en = rawEn.trim();
      const vi = rawVi.trim();
      if (
        en.length === 0 ||
        vi.length === 0 ||
        en.length > MAX_NOTICE_LENGTH ||
        vi.length > MAX_NOTICE_LENGTH
      ) {
        throw invalidField(
          `en and vi must each be 1 to ${MAX_NOTICE_LENGTH} characters`,
          'value',
        );
      }
      return { [Locale.EN]: en, [Locale.VI]: vi };
    }
  }
}
