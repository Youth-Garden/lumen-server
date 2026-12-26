import { ErrorItem } from '../../presentation/response/error-item';
import { AppException } from './app.exception';
import { CommonEx } from './common.exception';

export function invalidField(message: string, field: string): AppException {
  return new AppException({
    ...CommonEx.ValidationError,
    errors: [new ErrorItem(message, field)],
  });
}
