import { EntityNotFoundError, QueryFailedError } from 'typeorm';
import { describeError } from '../describe-error';

const EMAIL = 'marked.person@example.com';

describe('describeError', () => {
  it('should keep only the code, table, constraint and stack of a database error', () => {
    const driverError = Object.assign(
      new Error(`duplicate key\n    at ${EMAIL} (Marked Name)`),
      {
        code: '23505',
        severity: 'ERROR',
        table: 'iam_users',
        constraint: 'UQ_email',
        detail: `Key (email)=(${EMAIL}) already exists.`,
      },
    );
    const error = new QueryFailedError(
      'INSERT INTO iam_users VALUES ($1, $2)',
      [EMAIL, 'Marked Name'],
      driverError,
    );

    for (const [thrown, name] of [
      [error, 'QueryFailedError'],
      [driverError, 'Error'],
    ] as const) {
      const [summary, ...stack] = describeError(thrown).split('\n');

      expect(summary).toBe(
        `${name} code=23505 table=iam_users constraint=UQ_email`,
      );
      expect(stack.length).toBeGreaterThan(0);
      expect(stack.join('\n')).toContain('describe-error.spec.ts');
      expect(stack.join('\n')).not.toMatch(/marked|INSERT/i);
    }
  });

  it('should leave out the search values of a missing entity', () => {
    const error = new EntityNotFoundError('User', { name: 'Marked Name' });

    expect(describeError(error)).not.toContain('Marked Name');
  });

  it('should keep the message of other errors without email addresses', () => {
    const text = describeError(
      new TypeError(`Cannot mail "${EMAIL}"\nor marked.person%40example.com`),
    );

    expect(text.split('\n')[0]).toBe(
      'TypeError: Cannot mail [email] or [email]',
    );
    expect(text).not.toContain('marked');
  });

  it('should describe thrown values that are not errors', () => {
    expect(describeError({ message: 'Invalid image', http_code: 400 })).toBe(
      'Object: Invalid image',
    );
    expect(describeError(`refused ${EMAIL}`)).toBe('refused [email]');
    expect(describeError(undefined)).toBe('undefined');
  });
});
