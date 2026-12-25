import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Test } from '@nestjs/testing';
import { AppException } from '../../../../../shared/domain/exceptions';
import { TimeZoneMode } from '../../../domain/enums/time-zone-mode.enum';
import { User } from '../../../domain/entities/user.entity';
import { AuthProvider } from '../../../domain/enums/auth-provider.enum';
import { StoredFileRemover } from '../../../../../shared/infrastructure/storage/stored-file-remover';
import { AuthEx } from '../../../domain/exceptions/auth.exception';
import { USER_REPOSITORY } from '../../../domain/repositories/user.repository.interface';
import { GetMeHandler } from '../../queries/get-me.handler';
import { GetMeQuery } from '../../queries/get-me.query';
import { UpdateProfileCommand } from '../update-profile.command';
import { UpdateProfileHandler } from '../update-profile.handler';

describe('UpdateProfileHandler', () => {
  let handler: UpdateProfileHandler;
  let getMeHandler: GetMeHandler;
  let cache: Map<string, unknown>;

  const mockUserRepo = { findById: jest.fn(), update: jest.fn() };
  const remover = { remove: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    cache = new Map();
    const user = User.restore(
      'user-1',
      'an@example.com',
      AuthProvider.EMAIL,
      null,
      null,
      new Date(),
      new Date(),
      'An',
      'https://cdn.example.com/a.png',
      '0901234567',
      false,
      false,
      'Asia/Ho_Chi_Minh',
      TimeZoneMode.AUTO,
      'avatars/an.png',
    );
    mockUserRepo.findById.mockResolvedValue(user);
    mockUserRepo.update.mockImplementation(
      (_id: string, change: (user: User) => string | null) =>
        Promise.resolve({ user, result: change(user) }),
    );

    const module = await Test.createTestingModule({
      providers: [
        UpdateProfileHandler,
        GetMeHandler,
        { provide: StoredFileRemover, useValue: remover },
        { provide: USER_REPOSITORY, useValue: mockUserRepo },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: (key: string) => Promise.resolve(cache.get(key)),
            set: (key: string, value: unknown) =>
              Promise.resolve(cache.set(key, value)),
            del: (key: string) => Promise.resolve(cache.delete(key)),
          },
        },
      ],
    }).compile();

    handler = module.get(UpdateProfileHandler);
    getMeHandler = module.get(GetMeHandler);
  });

  it('should keep avatar and phone when only full name is sent', async () => {
    const result = await handler.execute(
      new UpdateProfileCommand('user-1', 'Bình'),
    );

    expect(result).toMatchObject({
      fullName: 'Bình',
      avatarUrl: 'https://cdn.example.com/a.png',
      phone: '0901234567',
    });
  });

  it('should remove avatar and phone when null is sent', async () => {
    const result = await handler.execute(
      new UpdateProfileCommand('user-1', undefined, null, null),
    );

    expect(result).toMatchObject({
      fullName: 'An',
      avatarUrl: null,
      phone: null,
    });
  });

  it('should return fresh data from GET /me when profile was cached before saving', async () => {
    await getMeHandler.execute(new GetMeQuery('user-1'));
    expect(cache.size).toBe(1);

    await handler.execute(new UpdateProfileCommand('user-1', 'Bình'));

    await expect(
      getMeHandler.execute(new GetMeQuery('user-1')),
    ).resolves.toMatchObject({ fullName: 'Bình' });
  });

  it('should throw UserNotFound when the account no longer exists', async () => {
    mockUserRepo.update.mockResolvedValue(null);

    await expect(
      handler.execute(new UpdateProfileCommand('user-1', 'Bình')),
    ).rejects.toThrow(new AppException(AuthEx.UserNotFound));
    expect(remover.remove).not.toHaveBeenCalled();
  });

  it.each([
    ['replaced', 'https://example.com/other.png', [['avatars/an.png']]],
    ['removed', null, [['avatars/an.png']]],
    ['kept', 'https://cdn.example.com/a.png', []],
    ['not sent', undefined, []],
  ])(
    'should delete the stored picture only when it is dropped: %s (AC-573)',
    async (_case, avatarUrl, removed) => {
      await handler.execute(
        new UpdateProfileCommand('user-1', 'An', avatarUrl),
      );

      expect(remover.remove.mock.calls).toEqual(removed);
    },
  );

  it('should not delete a picture when the change is not saved (AC-573)', async () => {
    mockUserRepo.update.mockRejectedValue(new Error('not saved'));

    await expect(
      handler.execute(new UpdateProfileCommand('user-1', undefined, null)),
    ).rejects.toThrow('not saved');
    expect(remover.remove).not.toHaveBeenCalled();
  });
});
