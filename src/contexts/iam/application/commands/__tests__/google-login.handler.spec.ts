import { ConfigService } from '@nestjs/config';
import { OAuth2Client, TokenInfo } from 'google-auth-library';
import {
  GoogleAuthPayload,
  GoogleAuthService,
  HttpClientService,
  TokenService,
} from '../../../../../shared/application/services';
import { StorageService } from '../../../../../shared/infrastructure/storage/storage.service';
import { User } from '../../../domain/entities/user.entity';
import { ISessionRepository } from '../../../domain/repositories/session.repository.interface';
import { SignInService } from '../../services/sign-in.service';
import { IUserRepository } from '../../../domain/repositories/user.repository.interface';
import { GoogleLoginCommand } from '../google-login.command';
import { GoogleLoginHandler } from '../google-login.handler';

const CLIENT_ID = 'lumen.apps.googleusercontent.com';

describe('GoogleLoginHandler', () => {
  const users = new Map<string, User>();
  const createSession = jest.fn(() => Promise.resolve('session-1'));
  const getUserInfo = jest.fn();
  let getTokenInfo: jest.SpyInstance<Promise<TokenInfo>>;
  let handler: GoogleLoginHandler;

  beforeEach(() => {
    users.clear();
    createSession.mockClear();
    getTokenInfo = jest
      .spyOn(OAuth2Client.prototype, 'getTokenInfo')
      .mockImplementation(() => Promise.resolve(tokenInfo(CLIENT_ID)));
    getUserInfo.mockReset().mockResolvedValue(googleUser());

    const userRepository: Partial<IUserRepository> = {
      findByEmail: (email) => Promise.resolve(users.get(email) ?? null),
      save: (user) => {
        users.set(user.email, user);
        return Promise.resolve(user);
      },
    };
    const sessionRepository: Partial<ISessionRepository> = {
      create: createSession,
    };
    const tokenService: Partial<TokenService> = {
      generateAccessToken: () => 'access',
      generateRefreshToken: () => 'refresh',
      getRefreshTokenExpiresAt: () => new Date(),
    };
    handler = new GoogleLoginHandler(
      userRepository as IUserRepository,
      new SignInService(
        sessionRepository as ISessionRepository,
        tokenService as TokenService,
      ),
      new GoogleAuthService(
        {
          getOrThrow: () => CLIENT_ID,
        } as Partial<ConfigService> as ConfigService,
        { get: getUserInfo } as Partial<HttpClientService> as HttpClientService,
      ),
      {} as StorageService,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  const tokenInfo = (aud: string): TokenInfo => ({
    aud,
    scopes: ['email'],
    expiry_date: Date.now() + 1000,
  });
  const googleUser = (
    overrides: Partial<GoogleAuthPayload> = {},
  ): Partial<GoogleAuthPayload> => ({
    sub: 'google-1',
    email: 'learner@example.com',
    email_verified: true,
    name: 'Learner',
    ...overrides,
  });
  const login = () => handler.execute(new GoogleLoginCommand('google-token'));
  const expectRefused = async () => {
    await expect(login()).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
      httpStatus: 401,
    });
    expect(users.size).toBe(0);
    expect(createSession).not.toHaveBeenCalled();
  };

  it('should create an account and a session when the token was issued for Lumen', async () => {
    await expect(login()).resolves.toMatchObject({
      accessToken: 'access',
      user: { email: 'learner@example.com', fullName: 'Learner' },
    });

    expect(getTokenInfo).toHaveBeenCalledWith('google-token');
    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('should refuse a token issued for another application', async () => {
    getTokenInfo.mockResolvedValue(
      tokenInfo('other.apps.googleusercontent.com'),
    );

    await expectRefused();
    expect(getUserInfo).not.toHaveBeenCalled();
  });

  it('should refuse an expired token', async () => {
    getTokenInfo.mockRejectedValue(new Error('invalid_token'));

    await expectRefused();
  });

  it.each([false, undefined])(
    'should refuse the login when email_verified is %p',
    async (email_verified) => {
      getUserInfo.mockResolvedValue(googleUser({ email_verified }));

      await expectRefused();
    },
  );

  it.each(['learner@example.com', 'Learner@Example.com'])(
    'should reuse the account stored as %s when Google sends capital letters',
    async (storedEmail) => {
      const existing = User.create(storedEmail);
      users.set(storedEmail, existing);
      getUserInfo.mockResolvedValue(
        googleUser({ email: 'Learner@Example.com' }),
      );

      const result = await login();

      expect(result.user.id).toBe(existing.id);
      expect(users.size).toBe(1);
    },
  );
});
