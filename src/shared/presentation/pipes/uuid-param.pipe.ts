import { ArgumentMetadata, ParseUUIDPipe } from '@nestjs/common';
import { AppException, CommonEx } from '../../domain/exceptions';
import { ErrorItem } from '../response/error-item';

/** Returns ids in lower case, as the database does, so they can be compared. */
class UuidParamPipe extends ParseUUIDPipe {
  async transform(value: string, metadata: ArgumentMetadata): Promise<string> {
    return (await super.transform(value, metadata)).toLowerCase();
  }
}

export function createUuidParamPipe(field: string): ParseUUIDPipe {
  return new UuidParamPipe({
    exceptionFactory: (message: string) =>
      new AppException({
        ...CommonEx.ValidationError,
        errors: [new ErrorItem(message, field)],
      }),
  });
}
