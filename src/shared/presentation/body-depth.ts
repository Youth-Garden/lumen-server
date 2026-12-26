import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppException, CommonEx } from '../domain/exceptions';

export const MAX_BODY_DEPTH = 32;

/** Walks level by level, because recursion overflows the stack on deep bodies. */
export function isNestedDeeperThan(value: unknown, maxDepth: number): boolean {
  let level = [value].filter(isContainer);
  for (let depth = 0; level.length > 0; depth++) {
    if (depth === maxDepth) return true;
    level = level.flatMap((container) =>
      Object.values(container).filter(isContainer),
    );
  }
  return false;
}

function isContainer(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

/** Runs before the guards and pipes, so no route has to handle deep bodies. */
export function limitBodyDepth(app: NestFastifyApplication): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('preValidation', (request, _reply, done) => {
      if (!isNestedDeeperThan(request.body, MAX_BODY_DEPTH)) return done();
      done(
        new AppException({
          ...CommonEx.ValidationError,
          message: `The body has more than ${MAX_BODY_DEPTH} nested levels`,
        }),
      );
    });
}
