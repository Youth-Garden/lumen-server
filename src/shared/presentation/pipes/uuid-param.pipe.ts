import { ParseUUIDPipe } from '@nestjs/common';
import { AppException, CommonEx } from '../../domain/exceptions';
import { ErrorItem } from '../response/error-item';

export function createUuidParamPipe(field: string): ParseUUIDPipe {
  return new ParseUUIDPipe({
    exceptionFactory: (message: string) =>
      new AppException({
        ...CommonEx.ValidationError,
        errors: [new ErrorItem(message, field)],
      }),
  });
}
