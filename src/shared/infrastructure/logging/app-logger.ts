import { ConsoleLogger } from '@nestjs/common';
import { describeError } from './describe-error';

/** Also covers errors logged by Nest itself, such as failed event handlers. */
export class AppLogger extends ConsoleLogger {
  error(message: unknown, ...details: unknown[]): void {
    super.error(toSafeText(message), ...details.map(toSafeText));
  }

  warn(message: unknown, ...details: unknown[]): void {
    super.warn(toSafeText(message), ...details.map(toSafeText));
  }

  fatal(message: unknown, ...details: unknown[]): void {
    super.fatal(toSafeText(message), ...details.map(toSafeText));
  }
}

function toSafeText(value: unknown): unknown {
  return typeof value === 'object' && value !== null
    ? describeError(value)
    : value;
}
