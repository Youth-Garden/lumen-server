import { validationSchema } from '../validation.schema';

describe('validationSchema', () => {
  const failedKeys = (env: Record<string, string>): string[] => {
    const { error } = validationSchema.validate(env, {
      abortEarly: false,
      allowUnknown: true,
    });
    return error?.details.map(({ path }) => String(path[0])) ?? [];
  };

  it.each<Record<string, string>>([{}, { RESEND_API_KEY: '' }])(
    'should not need RESEND_API_KEY in development, given %p',
    (env) => {
      expect(failedKeys({ NODE_ENV: 'development', ...env })).not.toContain(
        'RESEND_API_KEY',
      );
    },
  );

  it.each<Record<string, string>>([
    { NODE_ENV: 'production' },
    { NODE_ENV: 'staging' },
    { NODE_ENV: 'test' },
    { NODE_ENV: 'production', RESEND_API_KEY: '' },
    {},
  ])('should reject a missing RESEND_API_KEY, given %p', (env) => {
    expect(failedKeys(env)).toContain('RESEND_API_KEY');
  });
});
