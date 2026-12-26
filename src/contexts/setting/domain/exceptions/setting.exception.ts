import type { ExceptionMap } from '../../../../shared/domain/exceptions/app.exception';

export const SettingEx = {
  SettingNotFound: {
    code: 'SETTING_NOT_FOUND',
    message: 'Setting not found',
    httpStatus: 404,
  },
} satisfies ExceptionMap;
