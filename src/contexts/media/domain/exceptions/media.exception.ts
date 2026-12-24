import type { ExceptionMap } from '../../../../shared/domain/exceptions/app.exception';

export const MediaEx = {
  NotFound: {
    code: 'MEDIA_NOT_FOUND',
    message: 'File not found',
    httpStatus: 404,
  },
  InvalidFile: {
    code: 'MEDIA_INVALID_FILE',
    message: 'The file is damaged or of a type that is not accepted',
    httpStatus: 400,
  },
  TooLarge: {
    code: 'MEDIA_TOO_LARGE',
    message: 'The file is too large',
    httpStatus: 413,
  },
  StorageFailed: {
    code: 'MEDIA_STORAGE_FAILED',
    message: 'The file could not be stored. Please try again.',
    httpStatus: 502,
  },
  InUse: {
    code: 'MEDIA_IN_USE',
    message: 'The file is still in use',
    httpStatus: 409,
  },
  NotAllowed: {
    code: 'MEDIA_NOT_ALLOWED',
    message: 'Choose a file from the library',
    httpStatus: 400,
  },
} satisfies ExceptionMap;
