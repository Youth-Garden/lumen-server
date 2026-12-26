import type { ExceptionMap } from './app.exception';

export const AdminEx = {
  VersionConflict: {
    code: 'ADMIN_VERSION_CONFLICT',
    message: 'Someone else changed this item',
    httpStatus: 409,
  },
  SelectionChanged: {
    code: 'ADMIN_SELECTION_CHANGED',
    message: 'The selected items are not the same anymore',
    httpStatus: 409,
  },
  SelectionTooLarge: {
    code: 'ADMIN_SELECTION_TOO_LARGE',
    message: 'Too many items are selected',
    httpStatus: 409,
  },
} satisfies ExceptionMap;
