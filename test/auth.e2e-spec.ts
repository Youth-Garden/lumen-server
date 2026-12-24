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

  describe('nested bodies', () => {
    const nested = (levels: number, value = '1') =>
      '{"a":'.repeat(levels) + value + '}'.repeat(levels);
    const send = (method: 'POST' | 'PUT', url: string, payload: string) =>
      test.app.inject({
        method,
        url: `/api/${url}`,
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': randomAddress(),
        },
        payload,
      });

    it.each([
      ['POST', 'iam/login'],
      ['POST', 'iam/email-otp/send'],
      ['POST', 'iam/refresh'],
      ['POST', 'iam/logout'],
      ['PUT', 'iam/profile'],
    ] as const)(
      'should answer 400 to a very deep body on %s %s and keep running',
      async (method, url) => {
        for (const payload of [
          nested(33),
          nested(150_000),
          '['.repeat(200_000) + ']'.repeat(200_000),
        ]) {
          const response = await send(method, url, payload);
          expect(response.statusCode).toBe(400);
          expect(response.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
        }
        expect((await send('POST', 'iam/logout', '{}')).statusCode).toBe(201);
      },
    );

    it('should accept 32 levels and still find a NUL character there', async () => {
      expect((await send('POST', 'iam/logout', nested(32))).statusCode).toBe(
        201,
      );
      const response = await send(
        'POST',
        'iam/login',
        nested(32, JSON.stringify('a\0b')),
      );
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        errors: [{ message: 'must not contain NUL characters' }],
      });
    });
  });
});
