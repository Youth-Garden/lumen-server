import {
  ArgumentMetadata,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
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

// Postgres cannot store the NUL character in text or jsonb columns.
function findNulCharacter(value: unknown, path: string): string | null {
  if (typeof value === 'string') return value.includes('\0') ? path : null;
  if (typeof value !== 'object' || value === null) return null;

  for (const [key, child] of Object.entries(value)) {
    if (key.includes('\0')) return path;
    const found = findNulCharacter(child, path ? `${path}.${key}` : key);
    if (found !== null) return found;
  }
  return null;
}

export function rejectNulCharacters(value: unknown, path = ''): void {
  const field = findNulCharacter(value, path);
  if (field === null) return;
  throw new AppException({
    ...CommonEx.ValidationError,
    errors: [new ErrorItem('must not contain NUL characters', field)],
  });
}

export function normalizeUuid(value: string): string {
  return value.toLowerCase();
}

export function lowercaseUuids(value: unknown): unknown {
  if (typeof value === 'string') {
    return isUUID(value) ? normalizeUuid(value) : value;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      value[i] = lowercaseUuids(value[i]);
    }
    return value;
  }
  if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      record[key] = lowercaseUuids(record[key]);
    }
    return value;
  }
  return value;
}

class RequestValidationPipe extends ValidationPipe {
  async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    if (metadata.type !== 'custom') rejectNulCharacters(value, metadata.data);
    const validated = (await super.transform(value, metadata)) as unknown;
    return metadata.type !== 'custom' ? lowercaseUuids(validated) : validated;
  }
}

export function createValidationPipe(): ValidationPipe {
  return new RequestValidationPipe({
    exceptionFactory: (errors: ValidationError[]) => {
      return new AppException({
        ...CommonEx.ValidationError,
        errors: toErrorItems(errors),
      });
    },
  });
}
