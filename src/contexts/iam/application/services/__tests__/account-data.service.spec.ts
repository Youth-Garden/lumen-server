import type { Cache } from 'cache-manager';
import RedisMock from 'ioredis-mock';
import { DataSource, EntityManager } from 'typeorm';
import { HashingService } from '../../../../../shared/application/services';
import { RedisService } from '../../../../../shared/infrastructure/redis/redis.service';
import { StoredFileRemover } from '../../../../../shared/infrastructure/storage/stored-file-remover';
import { AccessEx } from '../../../domain/exceptions/access.exception';
import { AccountDataService } from '../account-data.service';
import { IamEmailService } from '../iam-email.service';

describe('AccountDataService (EXP-03-BE)', () => {
  const createFixture = () => {
    const redis = new RedisMock();
    const sentCodes: Array<{ email: string; code: string }> = [];
    const removedKeys: string[] = [];
    const managerQuery = jest.fn();
    const dataSourceQuery = jest.fn();

    const dataSource = {
      query: dataSourceQuery,
      transaction: jest.fn(<T>(cb: (manager: EntityManager) => Promise<T>) =>
        cb({ query: managerQuery } as unknown as EntityManager),
      ),
    } as unknown as DataSource;

    const hashingService = {
      hash: jest.fn((v: string) => Promise.resolve(`hash:${v}`)),
      compare: jest.fn((v: string, h: string) =>
        Promise.resolve(h === `hash:${v}`),
      ),
    } as unknown as HashingService;

    const iamEmailService = {
      sendOtpEmail: jest.fn((email: string, code: string) => {
        sentCodes.push({ email, code });
        return Promise.resolve();
      }),
    } as unknown as IamEmailService;

    const storedFileRemover = {
      remove: jest.fn((key: string) => {
        removedKeys.push(key);
        return Promise.resolve();
      }),
    } as unknown as StoredFileRemover;

    const cache = {
      del: jest.fn().mockResolvedValue(undefined),
    } as unknown as Cache;

    const service = new AccountDataService(
      dataSource,
      { getClient: () => redis } as unknown as RedisService,
      hashingService,
      iamEmailService,
      storedFileRemover,
      cache,
    );

    return {
      service,
      redis,
      sentCodes,
      removedKeys,
      dataSourceQuery,
      managerQuery,
      iamEmailService,
    };
  };

  it('should reject wrong deletion code and invalidate after 5 failed attempts (AC-447)', async () => {
    const { service, redis, sentCodes, dataSourceQuery } = createFixture();
    dataSourceQuery.mockResolvedValueOnce([
      { id: 'u1', email: 'u1@example.com' },
    ]);

    await service.sendDeletionCode('u1');
    expect(sentCodes).toHaveLength(1);
    const validCode = sentCodes[0].code;
    const wrongCode = validCode === '000000' ? '111111' : '000000';

    for (let i = 0; i < 5; i++) {
      await expect(
        service.deleteAccount('u1', wrongCode),
      ).rejects.toMatchObject({
        code: AccessEx.DeletionCodeInvalid.code,
        httpStatus: 400,
      });
    }

    await expect(service.deleteAccount('u1', validCode)).rejects.toMatchObject({
      code: AccessEx.DeletionCodeInvalid.code,
      httpStatus: 400,
    });
    await redis.quit();
  });

  it('should refuse deleting the last active admin with 409 IAM_LAST_ADMIN (AC-448)', async () => {
    const { service, redis, sentCodes, dataSourceQuery, managerQuery } =
      createFixture();
    dataSourceQuery.mockResolvedValueOnce([
      { id: 'admin-1', email: 'admin@example.com' },
    ]);
    await service.sendDeletionCode('admin-1');

    managerQuery
      .mockResolvedValueOnce([
        { email: 'admin@example.com', avatarStorageKey: null },
      ])
      .mockResolvedValueOnce([{ id: 'role-admin' }])
      .mockResolvedValueOnce([{ userId: 'admin-1' }]);

    await expect(
      service.deleteAccount('admin-1', sentCodes[0].code),
    ).rejects.toMatchObject({
      code: AccessEx.LastAdmin.code,
      httpStatus: 409,
    });
    await redis.quit();
  });

  it('should delete the account in one transaction and remove the stored avatar afterwards (AC-445, AC-573)', async () => {
    const {
      service,
      redis,
      sentCodes,
      removedKeys,
      dataSourceQuery,
      managerQuery,
    } = createFixture();
    dataSourceQuery.mockResolvedValueOnce([
      { id: 'user-1', email: 'user@example.com' },
    ]);
    await service.sendDeletionCode('user-1');

    managerQuery
      .mockResolvedValueOnce([
        { email: 'user@example.com', avatarStorageKey: 'avatars/pic-1.jpg' },
      ])
      .mockResolvedValueOnce([{ id: 'role-admin' }])
      .mockResolvedValueOnce([{ userId: 'other-admin' }])
      .mockResolvedValue([]);

    await service.deleteAccount('user-1', sentCodes[0].code);

    expect(removedKeys).toEqual(['avatars/pic-1.jpg']);
    await redis.quit();
  });
});
