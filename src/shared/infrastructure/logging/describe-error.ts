import { TypeORMError } from 'typeorm';

const EMAIL_ADDRESS = /[^\s@<>()]+(?:@|%40)[^\s@<>()]+/g;
const STACK_FRAME = /^\s+at /;
const SQL_STATE = /^[0-9A-Z]{5}$/;

export function hideEmailAddresses(text: string): string {
  return text.replace(EMAIL_ADDRESS, '[email]');
}

/**
 * Describes an error for the log without personal data. Database messages,
 * details and parameters can hold what a person typed, so they are left out.
 */
export function describeError(error: unknown): string {
  if (typeof error !== 'object' || error === null) {
    return hideEmailAddresses(String(error));
  }
  const fields = new Map<string, unknown>(
    Object.entries(findDriverError(error) ?? error),
  );
  const name = error instanceof Error ? error.constructor.name : 'Object';
  const message = 'message' in error ? String(error.message) : '';

  const isDatabaseError =
    error instanceof TypeORMError ||
    (SQL_STATE.test(String(fields.get('code'))) && fields.has('severity'));
  const summary = isDatabaseError
    ? ['code', 'table', 'constraint']
        .filter((field) => typeof fields.get(field) === 'string')
        .map((field) => ` ${field}=${String(fields.get(field))}`)
        .join('')
    : `: ${hideEmailAddresses(message).replace(/\s*\n\s*/g, ' ')}`;

  return [`${name}${summary}`, ...stackFrames(error, message)].join('\n');
}

function findDriverError(error: object): object | null {
  if (!('driverError' in error)) return null;
  const { driverError } = error;
  return typeof driverError === 'object' ? driverError : null;
}

function stackFrames(error: object, message: string): string[] {
  if (!(error instanceof Error) || !error.stack) return [];
  const messageStart = error.stack.indexOf(message);
  const frames =
    messageStart < 0
      ? error.stack
      : error.stack.slice(messageStart + message.length);
  return frames.split('\n').filter((line) => STACK_FRAME.test(line));
}
