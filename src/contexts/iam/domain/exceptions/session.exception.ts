import type { ExceptionMap } from '../../../../shared/domain/exceptions/app.exception';

export const SessionEx = {
  NotFound: {
    code: 'IAM_SESSION_NOT_FOUND',
    message: 'Session not found',
    httpStatus: 404,
  },
  Current: {
    code: 'IAM_SESSION_CURRENT',
    message: 'This is the session in use. Log out to end it.',
    httpStatus: 409,
  },
} satisfies ExceptionMap;
