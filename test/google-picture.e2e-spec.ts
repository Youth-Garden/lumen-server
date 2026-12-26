import axios from 'axios';
import { randomUUID } from 'crypto';
import { readFile } from 'fs/promises';
import * as path from 'path';
import { AuthProvider } from '../src/contexts/iam/domain/enums/auth-provider.enum';
import { UserEntity } from '../src/contexts/iam/infrastructure/entities/user.entity';
import { GoogleAuthService } from '../src/shared/application/services';
import { FILE_STORAGE } from '../src/shared/application/ports/file-storage';
import type { IFileStorage } from '../src/shared/application/ports/file-storage';
import { createTestApp, randomAddress, TestApp } from './support/test-app';

const STORAGE = 'https://files.example.com';

describe('Stored Google pictures (e2e)', () => {
  let test: TestApp;
  let uploadFile: jest.SpyInstance;

  beforeAll(async () => {
    test = await createTestApp();
    uploadFile = jest.spyOn(
      test.app.get<IFileStorage>(FILE_STORAGE, { strict: false }),
      'uploadFile',
    );
  });

  beforeEach(() => {
    uploadFile
      .mockReset()
      .mockImplementation((_file, name) =>
        Promise.resolve(`${STORAGE}/${name}`),
      );
    jest.spyOn(axios, 'get').mockResolvedValue({
      data: Buffer.from('picture'),
      headers: { 'content-type': 'image/png' },
    });
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await test?.close();
  });

  const users = () => test.dataSource.getRepository(UserEntity);
  const googleLogin = async (sub: string, email: string) => {
    jest
      .spyOn(
        test.app.get(GoogleAuthService, { strict: false }),
        'verifyIdToken',
      )
      .mockResolvedValue({
        sub,
        email,
        email_verified: true,
        name: 'Learner',
        given_name: 'Learner',
        family_name: '',
        picture: 'https://lh3.googleusercontent.com/a/picture',
      });
    const response = await test.app.inject({
      method: 'POST',
      url: '/api/iam/google-login',
      headers: { 'x-forwarded-for': randomAddress() },
      payload: { idToken: 'token' },
    });
    expect(response.statusCode).toBe(201);
    const { data } = response.json<{ data: { accessToken: string } }>();
    return { body: response.body, token: data.accessToken };
  };

  it('should store the picture under a random name and keep its key private', async () => {
    const email = 'marked-person@example.com';
    const { body, token } = await googleLogin('109876543210', email);

    const user = await users().findOneByOrFail({ email });
    expect(user.avatarStorageKey).toMatch(/^avatars\/[0-9a-f-]{36}\.png$/);
    expect(user.avatarUrl).toBe(`${STORAGE}/${user.avatarStorageKey}`);
    expect(user.avatarUrl).not.toMatch(/109876543210|marked-person/);
    expect(body).not.toContain('avatarStorageKey');

    const headers = { authorization: `Bearer ${token}` };
    const update = await test.app.inject({
      method: 'PUT',
      url: '/api/iam/profile',
      headers,
      payload: { fullName: 'New name', avatarStorageKey: 'avatars/other.png' },
    });
    const me = await test.app.inject({ url: '/api/iam/me', headers });

    expect([update.statusCode, me.statusCode]).toEqual([200, 200]);
    expect(update.body + me.body).not.toContain('avatarStorageKey');
    await expect(users().findOneByOrFail({ email })).resolves.toMatchObject({
      fullName: 'New name',
      avatarStorageKey: user.avatarStorageKey,
    });
  });

  it('should keep the Google address and no key when storing fails', async () => {
    uploadFile.mockRejectedValue(new Error('no storage'));

    await googleLogin('1', 'no-storage@example.com');

    await expect(
      users().findOneByOrFail({ email: 'no-storage@example.com' }),
    ).resolves.toMatchObject({
      avatarUrl: 'https://lh3.googleusercontent.com/a/picture',
      avatarStorageKey: null,
    });
  });

  it('should give migration 0020 keys only to the owners of a stored picture', async () => {
    const own = (id: string) => `avatars/google_${id}_1700000000000.jpg`;
    const cases: [string | null, string | null, string | null][] = [
      ['100', `${STORAGE}/${own('100')}`, own('100')],
      [
        '101',
        `https://res.cloudinary.com/x/image/upload/v1/lumen/${own('101')}`,
        own('101'),
      ],
      ['102', `${STORAGE}/${own('102')}?size=96`, own('102')],
      ['103', `${STORAGE}/${own('100')}`, null],
      ['10', `${STORAGE}/${own('100')}`, null],
      ['1_0', `${STORAGE}/${own('100')}`, null],
      ['104', `${STORAGE}/${own('100')}/${own('104')}`, null],
      ['105', 'https://lh3.googleusercontent.com/a/105', null],
      ['106', null, null],
      [null, `${STORAGE}/${own('100')}`, null],
      ['', `${STORAGE}/avatars/google__1.jpg`, null],
    ];
    await test.dataSource.query(
      'ALTER TABLE "iam_users" DROP COLUMN "avatarStorageKey"',
    );
    const ids: string[] = [];
    for (const [providerId, avatarUrl] of cases) {
      const id = randomUUID();
      ids.push(id);
      await test.dataSource.query(
        `INSERT INTO "iam_users" ("id", "email", "authProvider", "providerId", "avatarUrl")
         VALUES ($1, $2, $3, $4, $5)`,
        [id, `${id}@example.com`, AuthProvider.GOOGLE, providerId, avatarUrl],
      );
    }

    await test.dataSource.query(
      await readFile(
        path.join(__dirname, '../migrations/0020_avatar_storage_key.sql'),
        'utf8',
      ),
    );

    for (const [index, [, avatarUrl, avatarStorageKey]] of cases.entries()) {
      await expect(
        users().findOneByOrFail({ id: ids[index] }),
      ).resolves.toMatchObject({ avatarUrl, avatarStorageKey });
    }
  });
});
