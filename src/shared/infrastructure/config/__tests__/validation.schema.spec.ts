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

  it.each(['production', 'development'])(
    'should need a sender address in %s when RESEND_API_KEY is set',
    (nodeEnv) => {
      const env = { NODE_ENV: nodeEnv, RESEND_API_KEY: 're_key' };

      expect(failedKeys(env)).toContain('EMAIL_FROM');
      expect(failedKeys({ ...env, EMAIL_FROM: '' })).toContain('EMAIL_FROM');
      expect(failedKeys({ ...env, EMAIL_FROM: 'Lumen' })).toContain(
        'EMAIL_FROM',
      );
      expect(
        failedKeys({ ...env, EMAIL_FROM: 'noreply@example.com' }),
      ).not.toContain('EMAIL_FROM');
    },
  );

  it.each<Record<string, string>>([{}, { RESEND_API_KEY: '', EMAIL_FROM: '' }])(
    'should not need a sender address in development without a key, given %p',
    (env) => {
      expect(failedKeys({ NODE_ENV: 'development', ...env })).not.toContain(
        'EMAIL_FROM',
      );
    },
  );

  it('should not start in production with files on the local disk', () => {
    const env = { NODE_ENV: 'production', MEDIA_STORAGE: 'local' };

    expect(failedKeys(env)).toContain('MEDIA_STORAGE');
    expect(failedKeys({ ...env, NODE_ENV: 'development' })).not.toContain(
      'MEDIA_STORAGE',
    );
    for (const value of ['remote', '']) {
      expect(failedKeys({ ...env, MEDIA_STORAGE: value })).not.toContain(
        'MEDIA_STORAGE',
      );
    }
    expect(failedKeys({ ...env, MEDIA_STORAGE: 'disk' })).toContain(
      'MEDIA_STORAGE',
    );
  });

  it('should default PORT to 8080 when unset (BASE-03)', () => {
    const result = validationSchema.validate(
      { NODE_ENV: 'development' },
      { abortEarly: false, allowUnknown: true },
    );

    expect((result.value as { PORT: number }).PORT).toBe(8080);
  });
});
