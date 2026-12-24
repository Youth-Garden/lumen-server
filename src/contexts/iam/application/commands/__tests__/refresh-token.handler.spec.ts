import type { TokenService } from '../../../../../shared/application/services';
import { User } from '../../../domain/entities/user.entity';
import type { ISessionRepository } from '../../../domain/repositories/session.repository.interface';
import type { IUserRepository } from '../../../domain/repositories/user.repository.interface';
import { RefreshTokenCommand } from '../refresh-token.command';
import { RefreshTokenHandler } from '../refresh-token.handler';

describe('RefreshTokenHandler', () => {
  const expiresAt = new Date('2030-01-08T00:00:00Z');
  const user = User.create('learner@example.com');
  const findById = jest.fn();
  const findValid = jest.fn();
  const rotate = jest.fn();
  const generateAccessToken = jest.fn(() => 'new-access');

  const handler = new RefreshTokenHandler(
    { findById } as Partial<IUserRepository> as IUserRepository,
    { findValid, rotate } as Partial<ISessionRepository> as ISessionRepository,
    {
      generateAccessToken,
      generateRefreshToken: () => 'new-refresh',
      getRefreshTokenExpiresAt: () => expiresAt,
    } as Partial<TokenService> as TokenService,
  );
  const refresh = () =>
    handler.execute(new RefreshTokenCommand('old-refresh', 'Jest', '10.0.0.1'));
  const invalid = { code: 'AUTH_INVALID_CREDENTIALS', httpStatus: 401 };

  beforeEach(() => {
    findById.mockReset().mockResolvedValue(user);
    findValid
      .mockReset()
      .mockResolvedValue({ id: 'session-1', userId: user.id });
    rotate.mockReset().mockResolvedValue(true);
  });

  it('should give new tokens and keep the session', async () => {
    const result = await refresh();

    expect(result).toMatchObject({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      user: { id: user.id },
    });
    expect(generateAccessToken).toHaveBeenCalledWith(user.id, 'session-1');
    expect(rotate).toHaveBeenCalledWith('old-refresh', {
      refreshToken: 'new-refresh',
      expiresAt,
      userAgent: 'Jest',
      ipAddress: '10.0.0.1',
    });
  });

  it('should refuse a token without a valid session', async () => {
    findValid.mockResolvedValue(null);

    await expect(refresh()).rejects.toMatchObject(invalid);
  });

  it.each([{ isLocked: true }, { isDeleted: true }])(
    'should refuse and keep the token when the account is %p',
    async (state) => {
      findById.mockResolvedValue({ id: user.id, ...state });

      await expect(refresh()).rejects.toMatchObject(invalid);
      expect(rotate).not.toHaveBeenCalled();
    },
  );

  it('should refuse when the session ended while refreshing', async () => {
    rotate.mockResolvedValue(false);

    await expect(refresh()).rejects.toMatchObject(invalid);
  });
});
