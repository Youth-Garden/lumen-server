import { ValidationPipe, ValidationError } from '@nestjs/common';
import { AppException, CommonEx } from '../../domain/exceptions';
import { ErrorItem } from '../response/error-item';

function toErrorItems(errors: ValidationError[], parentPath = ''): ErrorItem[] {
  return errors.flatMap((error) => {
    const path = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const own = error.constraints
      ? [new ErrorItem(Object.values(error.constraints).join(', '), path)]
      : [];
    return [...own, ...toErrorItems(error.children ?? [], path)];
  });
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    exceptionFactory: (errors: ValidationError[]) => {
      return new AppException({
        ...CommonEx.ValidationError,
        errors: toErrorItems(errors),
      });
    },
  });
}
