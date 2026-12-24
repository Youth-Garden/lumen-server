import { randomUUID } from 'crypto';
import { createTestApp, randomAddress, TestApp } from './support/test-app';

describe('Authentication (e2e)', () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(() => test?.close());

  const post = (path: string, payload: object) =>
    test.app.inject({
      method: 'POST',
      url: `/api/iam/${path}`,
      headers: { 'x-forwarded-for': randomAddress() },
      payload,
    });

  it.each(['refresh', 'logout'])(
    'should answer 400 when the token sent to %s contains a NUL character',
    async (path) => {
      const response = await post(path, { refreshToken: 'abc\0def' });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        code: 'VALIDATION_ERROR',
        errors: [{ field: 'refreshToken' }],
      });
    },
  );

  it.each([
    [undefined, 201],
    ['vi', 201],
    ['en', 201],
    ['fr', 400],
    ['', 400],
    [null, 400],
  ])(
    'should answer to a code request in language %p with %i',
    async (language, status) => {
      const response = await post('email-otp/send', {
        email: `${randomUUID()}@example.com`,
        language,
      });

      expect(response.statusCode).toBe(status);
    },
  );
});
