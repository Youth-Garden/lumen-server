import fastifyCookie from '@fastify/cookie';
import { Controller, Get, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { AuthEx } from '../../../../contexts/iam/domain/exceptions/auth.exception';
import { ACCOUNT_ACCESS_REPOSITORY } from '../../../application/ports/account-access.repository';
import { TokenType } from '../../../constants/enums';
import { CurrentUser } from '../../../presentation/decorators/current-user.decorator';
import { Public } from '../../../presentation/decorators/public.decorator';
import { RefreshToken } from '../../../presentation/decorators/refresh-token.decorator';
import { ExceptionsFilter } from '../../../presentation/filters/exception.filter';
import { JwtAuthGuard } from '../../../presentation/guards/jwt-auth.guard';
import { JwtStrategy } from '../jwt.strategy';

const SECRET = 'test-secret-with-at-least-32-characters';

@Controller()
class ProbeController {
  @Get('me')
  me(@CurrentUser() userId: string): { userId: string } {
    return { userId };
  }

  @Public()
  @Post('refresh')
  refresh(@RefreshToken() token: string): { token: string } {
    return { token };
  }

  @Public()
  @Post('logout')
  logout(@RefreshToken({ required: false }) token: string | null): {
    token: string | null;
  } {
    return { token };
  }
}

describe('JWT authentication', () => {
  let app: NestFastifyApplication;
  const findActive = jest.fn();
  const jwt = new JwtService({ secret: SECRET });
  const bearerFor = (sub: string) =>
    `Bearer ${jwt.sign({ sub, sid: 'session-1', type: TokenType.ACCESS })}`;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProbeController],
      providers: [
        JwtStrategy,
        {
          provide: ACCOUNT_ACCESS_REPOSITORY,
          useValue: { findActive },
        },
        { provide: ConfigService, useValue: { getOrThrow: () => SECRET } },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    const pluginHost: { register(plugin: unknown): PromiseLike<unknown> } = app;
    await pluginHost.register(fastifyCookie);
    app.useGlobalFilters(new ExceptionsFilter());
    await app.init();
  });

  beforeEach(() => {
    findActive
      .mockReset()
      .mockResolvedValue({ isAdmin: false, roles: [], permissions: [] });
  });

  afterAll(() => app.close());

  it('should return 401 when the account is locked, deleted or gone', async () => {
    findActive.mockResolvedValue(null);

    const response = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: bearerFor('user-a') },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('should ignore the role in tokens signed by the old version', async () => {
    const token = jwt.sign({
      sub: 'user-a',
      sid: 'session-1',
      role: 'ADMIN',
      type: TokenType.ACCESS,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.statusCode).toBe(200);
    expect(findActive).toHaveBeenCalledWith('user-a', 'session-1');
  });

  describe('access token', () => {
    it.each([
      ['no cookie', () => ({})],
      ['the frontend flag cookie', () => ({ jwta: 'true' })],
      ['garbage in the cookie', () => ({ jwta: 'a.b.c' })],
      [
        'a valid token of another user in the cookie',
        () => ({
          jwta: jwt.sign({
            sub: 'user-b',
            sid: 'session-1',
            type: TokenType.ACCESS,
          }),
        }),
      ],
    ])('should use the Bearer user when sent with %s', async (_l, cookies) => {
      const response = await app.inject({
        method: 'GET',
        url: '/me',
        headers: { authorization: bearerFor('user-a') },
        cookies: cookies(),
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ userId: 'user-a' });
    });

    it.each([
      ['there is no Bearer token', undefined],
      ['the Bearer token is invalid', 'Bearer a.b.c'],
    ])(
      'should return 401 when %s, even with a valid token in the cookie',
      async (_label, authorization) => {
        const response = await app.inject({
          method: 'GET',
          url: '/me',
          headers: authorization ? { authorization } : {},
          cookies: {
            jwta: jwt.sign({
              sub: 'user-a',
              sid: 'session-1',
              type: TokenType.ACCESS,
            }),
          },
        });

        expect(response.statusCode).toBe(401);
      },
    );
  });

  it.each([
    [
      'a refresh token signed with the same secret',
      { sid: 'session-1', type: TokenType.REFRESH },
    ],
    ['a token without a type', { sid: 'session-1' }],
    ['an access token without a session', { type: TokenType.ACCESS }],
  ])(
    'should return 401 when the Bearer token is %s',
    async (_label, claims) => {
      const token = jwt.sign({ sub: 'user-a', ...claims });

      const response = await app.inject({
        method: 'GET',
        url: '/me',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({ code: 'UNAUTHORIZED' });
    },
  );

  describe('refresh token', () => {
    const cookies = { jwtr: 'from-cookie' };

    it('should read the token from the body', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/refresh',
        payload: { refreshToken: 'from-body' },
        cookies,
      });

      expect(response.json()).toEqual({ token: 'from-body' });
    });

    it('should read the token from the x-refresh-token header', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/refresh',
        headers: { 'x-refresh-token': 'from-header' },
        cookies,
      });

      expect(response.json()).toEqual({ token: 'from-header' });
    });

    it('should treat a request with only the cookie as missing a token', async () => {
      const refresh = await app.inject({
        method: 'POST',
        url: '/refresh',
        cookies,
      });
      const logout = await app.inject({
        method: 'POST',
        url: '/logout',
        cookies,
      });

      expect(refresh.statusCode).toBe(401);
      expect(refresh.json()).toMatchObject({
        code: AuthEx.MissingRefreshToken.code,
      });
      expect(logout.json()).toEqual({ token: null });
    });
  });
});
