import type { ExceptionMap } from '../../../../shared/domain/exceptions/app.exception';

export const AuthEx = {
  UserNotFound: {
    code: 'AUTH_USER_NOT_FOUND',
    message: 'User not found',
    httpStatus: 404,
  },
  InvalidCredentials: {
    code: 'AUTH_INVALID_CREDENTIALS',
    message: 'Invalid email or OTP',
    httpStatus: 401,
  },
  EmailAlreadyExists: (email: string) => ({
    code: 'AUTH_EMAIL_ALREADY_EXISTS',
    message: `Email ${email} already exists`,
    httpStatus: 400,
  }),
  MissingRefreshToken: {
    code: 'AUTH_MISSING_REFRESH_TOKEN',
    message: 'Refresh token is missing',
    httpStatus: 401,
  },
  AccountLocked: {
    code: 'AUTH_ACCOUNT_LOCKED',
    message: 'This account is locked',
    httpStatus: 403,
  },
  RegistrationClosed: {
    code: 'AUTH_REGISTRATION_CLOSED',
    message: 'Registration is currently closed',
    httpStatus: 403,
  },
  EmailSendFailed: {
    code: 'AUTH_EMAIL_SEND_FAILED',
    message: 'Could not send the login code. Please try again.',
    httpStatus: 503,
  },
} satisfies ExceptionMap;
