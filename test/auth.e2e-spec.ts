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

  describe('sign-in, refresh, and logout flow (GATE-01a)', () => {
    it('should sign in by email OTP, read /me with Bearer token, rotate refresh tokens, and revoke on logout', async () => {
      const email = `${randomUUID()}@example.com`;
      const user = await test.signIn(email);

      const meResponse = await test.app.inject({
        method: 'GET',
        url: '/api/iam/me',
        headers: user.headers,
      });
      expect(meResponse.statusCode).toBe(200);
      expect(meResponse.json()).toMatchObject({
        data: { id: user.id, email },
      });

      const refreshResponse = await post('refresh', {
        refreshToken: user.refreshToken,
      });
      expect(refreshResponse.statusCode).toBe(201);
      const { data: rotated } = refreshResponse.json<{
        data: { accessToken: string; refreshToken: string };
      }>();
      expect(rotated.accessToken).toBeTruthy();
      expect(rotated.refreshToken).not.toBe(user.refreshToken);

      const reusedRefresh = await post('refresh', {
        refreshToken: user.refreshToken,
      });
      expect(reusedRefresh.statusCode).toBe(401);

      const logoutResponse = await post('logout', {
        refreshToken: rotated.refreshToken,
      });
      expect(logoutResponse.statusCode).toBe(201);

      const meAfterLogout = await test.app.inject({
        method: 'GET',
        url: '/api/iam/me',
        headers: { authorization: `Bearer ${rotated.accessToken}` },
      });
      expect(meAfterLogout.statusCode).toBe(401);

      const refreshAfterLogout = await post('refresh', {
        refreshToken: rotated.refreshToken,
      });
      expect(refreshAfterLogout.statusCode).toBe(401);
    });

    it('should invalidate the OTP after 5 wrong attempts even across different IPs', async () => {
      const email = `${randomUUID()}@example.com`;
      const sendResponse = await post('email-otp/send', { email });
      expect(sendResponse.statusCode).toBe(201);
      const validCode = test.emails.codes.get(email);
      expect(validCode).toMatch(/^\d{6}$/);
      const wrongCode = validCode === '000000' ? '111111' : '000000';

      for (let attempt = 0; attempt < 5; attempt++) {
        const failed = await post('login', { email, otp: wrongCode });
        expect(failed.statusCode).toBe(401);
      }

      const sixthAttempt = await post('login', { email, otp: validCode });
      expect(sixthAttempt.statusCode).toBe(401);
    });

    it('should return 503 when email delivery fails', async () => {
      const email = `${randomUUID()}@example.com`;
      test.emails.accept = false;
      try {
        const response = await post('email-otp/send', { email });
        expect(response.statusCode).toBe(503);
        expect(response.json()).toMatchObject({
          code: 'AUTH_EMAIL_SEND_FAILED',
        });
      } finally {
        test.emails.accept = true;
      }
    });
  });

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
