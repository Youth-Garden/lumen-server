import { Locale } from '../../../../shared/domain/types/translation.type';
import { AppSettingKey } from '../enums/app-setting-key.enum';
import { SettingEx } from '../exceptions/setting.exception';
import { parseSettingKey, validateSettingValue } from '../setting-rules';

describe('setting rules (ADM-BE-09, AC-342)', () => {
  it('should throw 404 SETTING_NOT_FOUND for unknown keys', () => {
    expect(() => parseSettingKey('unknownKey')).toThrow(
      expect.objectContaining({
        code: SettingEx.SettingNotFound.code,
        httpStatus: 404,
      }),
    );
  });

  it('should validate registrationOpen as boolean only', () => {
    expect(validateSettingValue(AppSettingKey.REGISTRATION_OPEN, false)).toBe(
      false,
    );
    expect(() =>
      validateSettingValue(AppSettingKey.REGISTRATION_OPEN, 'true'),
    ).toThrow(expect.objectContaining({ code: 'VALIDATION_ERROR' }));
  });

  it('should validate supportEmail as valid email or null', () => {
    expect(validateSettingValue(AppSettingKey.SUPPORT_EMAIL, null)).toBeNull();
    expect(
      validateSettingValue(AppSettingKey.SUPPORT_EMAIL, ' help@lumen.app '),
    ).toBe('help@lumen.app');
    expect(() =>
      validateSettingValue(AppSettingKey.SUPPORT_EMAIL, 'not-an-email'),
    ).toThrow(expect.objectContaining({ code: 'VALIDATION_ERROR' }));
  });

  it('should require both languages or null for maintenanceNotice', () => {
    expect(
      validateSettingValue(AppSettingKey.MAINTENANCE_NOTICE, null),
    ).toBeNull();
    expect(
      validateSettingValue(AppSettingKey.MAINTENANCE_NOTICE, {
        [Locale.EN]: 'Maintenance tonight',
        [Locale.VI]: 'Bảo trì tối nay',
      }),
    ).toEqual({
      [Locale.EN]: 'Maintenance tonight',
      [Locale.VI]: 'Bảo trì tối nay',
    });

    for (const invalid of [
      { [Locale.EN]: 'Only English' },
      { [Locale.EN]: 'English', [Locale.VI]: '   ' },
      { [Locale.EN]: 'a'.repeat(201), [Locale.VI]: 'b' },
      'plain string',
    ]) {
      expect(() =>
        validateSettingValue(AppSettingKey.MAINTENANCE_NOTICE, invalid),
      ).toThrow(expect.objectContaining({ code: 'VALIDATION_ERROR' }));
    }
  });
});
