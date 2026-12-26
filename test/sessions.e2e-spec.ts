import { JwtService } from '@nestjs/jwt';
import { createHash, randomUUID } from 'crypto';
import { readFile } from 'fs/promises';
import * as path from 'path';
import { ExpiredSessionCleanupJob } from '../src/contexts/iam/infrastructure/jobs/expired-session-cleanup.job';
import { SessionEntity } from '../src/contexts/iam/infrastructure/entities/session.entity';
import { TokenType } from '../src/shared/constants/enums';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const RACES = 50;
const SESSIONS = '/api/iam/sessions';

interface Device {
  id: string;
  signedInAt: string;
  lastUsedAt: string;
  isCurrent: boolean;
}

describe('Sessions (e2e)', () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(() => test?.close());

  const newEmail = () => `${randomUUID()}@example.com`;
  const sessions = () => test.dataSource.getRepository(SessionEntity);
  const call = (method: 'GET' | 'DELETE', url: string, user: SignedInUser) =>
    test.app.inject({
      method,
      url,
      headers: { ...user.headers, 'x-forwarded-for': randomAddress() },
    });
  const statusOf = async (user: SignedInUser) =>
    (await call('GET', '/api/iam/me', user)).statusCode;
  const devices = async (user: SignedInUser): Promise<Device[]> =>
    (await call('GET', SESSIONS, user)).json<{ data: Device[] }>().data;
  const refresh = (refreshToken: string) =>
    test.app.inject({
      method: 'POST',
      url: '/api/iam/refresh',
      headers: { 'x-forwarded-for': randomAddress() },
      payload: { refreshToken },
    });
  const refreshed = async (user: SignedInUser): Promise<SignedInUser> => {
    const response = await refresh(user.refreshToken);
    expect(response.statusCode).toBe(201);
    const { data } = response.json<{
      data: { accessToken: string; refreshToken: string };
    }>();
    return {
      ...user,
      ...data,
      headers: { authorization: `Bearer ${data.accessToken}` },
    };
  };
  const addSession = async (userId: string, expiresAt: Date) => {
    const session = sessions().create({
      userId,
      refreshTokenHash: createHash('sha256').update(randomUUID()).digest('hex'),
      lastUsedAt: new Date(),
      expiresAt,
    });
    await sessions().insert(session);
    return session.id;
  };

  it('should keep one row with the first sign-in time over ten refreshes', async () => {
    let user = await test.signIn(newEmail());
    const [before] = await devices(user);

    for (let i = 0; i < 10; i++) user = await refreshed(user);

    const after = await devices(user);
    expect(after).toEqual([
      {
        ...before,
        lastUsedAt: expect.any(String) as string,
        isCurrent: true,
      },
    ]);
    expect(Date.parse(after[0].lastUsedAt)).toBeGreaterThan(
      Date.parse(before.lastUsedAt),
    );
    expect(before.signedInAt).toBe(before.lastUsedAt);
    expect(Date.now() - Date.parse(before.signedInAt)).toBeLessThan(60_000);
  });

  it('should refuse a refresh token that was already used', async () => {
    const user = await test.signIn(newEmail());

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => refresh(user.refreshToken)),
    );

    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([
      201, 401, 401, 401, 401,
    ]);
  });

  it('should list the current device first and never the address', async () => {
    const email = newEmail();
    const first = await test.signIn(email);
    await test.signIn(email);

    const list = await devices(first);

    expect(list.map(({ isCurrent }) => isCurrent)).toEqual([true, false]);
    expect(Object.keys(list[0]).sort()).toEqual([
      'id',
      'isCurrent',
      'lastUsedAt',
      'signedInAt',
      'userAgent',
    ]);
  });

  it('should stop a device at once when it is signed out', async () => {
    const email = newEmail();
    const [here, other] = [await test.signIn(email), await test.signIn(email)];
    const [, target] = await devices(here);

    const response = await call('DELETE', `${SESSIONS}/${target.id}`, here);

    expect(response.statusCode).toBe(200);
    expect(await statusOf(other)).toBe(401);
    expect((await refresh(other.refreshToken)).statusCode).toBe(401);
    expect(await statusOf(here)).toBe(200);
  });

  it('should refuse the session of another person, an unknown one and the current one', async () => {
    const [here, stranger] = [
      await test.signIn(newEmail()),
      await test.signIn(newEmail()),
    ];
    const [own] = await devices(here);
    const [foreign] = await devices(stranger);
    const before = await sessions().find({ order: { id: 'ASC' } });
    const remove = async (id: string) => {
      const response = await call('DELETE', `${SESSIONS}/${id}`, here);
      return [response.statusCode, response.json<{ code: string }>().code];
    };

    expect(await remove(foreign.id)).toEqual([404, 'IAM_SESSION_NOT_FOUND']);
    expect(await remove(randomUUID())).toEqual([404, 'IAM_SESSION_NOT_FOUND']);
    expect(await remove(own.id)).toEqual([409, 'IAM_SESSION_CURRENT']);
    expect(await remove(own.id.toUpperCase())).toEqual([
      409,
      'IAM_SESSION_CURRENT',
    ]);
    expect(await remove('abc')).toEqual([400, 'VALIDATION_ERROR']);
    expect(await sessions().find({ order: { id: 'ASC' } })).toEqual(before);
  });

  it('should list or refuse a device that signs in while the others are signed out', async () => {
    for (let run = 0; run < RACES; run++) {
      const email = newEmail();
      const here = await test.signIn(email);
      const [joining] = await Promise.all([
        test.signIn(email),
        call('DELETE', SESSIONS, here),
      ]);

      const isListed = (await devices(here)).length === 2;
      expect(await statusOf(joining)).toBe(isListed ? 200 : 401);
      expect(await statusOf(here)).toBe(200);
    }
  });

  it('should sign out all other devices of this person only', async () => {
    const email = newEmail();
    const [here, other] = [await test.signIn(email), await test.signIn(email)];
    const stranger = await test.signIn(newEmail());

    expect((await call('DELETE', SESSIONS, here)).statusCode).toBe(200);

    expect(await statusOf(here)).toBe(200);
    expect(await statusOf(other)).toBe(401);
    expect(await statusOf(stranger)).toBe(200);
  });

  it('should refuse an access token without a session', async () => {
    const user = await test.signIn(newEmail());
    const token = test.app
      .get(JwtService, { strict: false })
      .sign({ sub: user.id, type: TokenType.ACCESS });

    const response = await call('GET', '/api/iam/me', {
      ...user,
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.statusCode).toBe(401);
    expect(await statusOf(await refreshed(user))).toBe(200);
  });

  describe('expired sessions', () => {
    const job = () => test.app.get(ExpiredSessionCleanupJob, { strict: false });

    it('should neither list nor accept them', async () => {
      const user = await test.signIn(newEmail());
      await addSession(user.id, new Date(Date.now() - 1000));
      expect(await devices(user)).toHaveLength(1);

      await sessions().update({ userId: user.id }, { expiresAt: new Date() });

      expect(await statusOf(user)).toBe(401);
      expect((await refresh(user.refreshToken)).statusCode).toBe(401);
    });

    it('should delete only them when two servers clean up at once', async () => {
      const user = await test.signIn(newEmail());
      await Promise.all(
        Array.from({ length: 20 }, () =>
          addSession(user.id, new Date(Date.now() - 1)),
        ),
      );
      const valid = await addSession(user.id, new Date(Date.now() + 5000));

      await Promise.all([job().run(), job().run()]);

      const left = (await sessions().findBy({ userId: user.id })).map(
        ({ id }) => id,
      );
      expect(left).toHaveLength(2);
      expect(left).toContain(valid);
    });

    it('should never delete a session that is being refreshed', async () => {
      for (let run = 0; run < RACES; run++) {
        const user = await test.signIn(newEmail());
        await sessions().update(
          { userId: user.id },
          { expiresAt: new Date(Date.now() + 5 + (run % 10)) },
        );

        const [response] = await Promise.all([
          refresh(user.refreshToken),
          job().run(),
          job().run(),
        ]);
        await job().run();

        expect(await sessions().countBy({ userId: user.id })).toBe(
          response.statusCode === 201 ? 1 : 0,
        );
      }
    });
  });

  it('should let people refresh after migration 0016 and keep no usable token', async () => {
    const sql = await readFile(
      path.join(__dirname, '../migrations/0016_hashed_refresh_tokens.sql'),
      'utf8',
    );
    const rollback = sql
      .split('\n')
      .filter((line) => line.startsWith('--   '))
      .map((line) => line.slice(2))
      .join('\n');
    const user = await test.signIn(newEmail());
    await test.dataSource.query(rollback);
    const insert = (token: string, signedInAt: string) =>
      test.dataSource.query(
        `INSERT INTO "iam_sessions" ("userId", "refreshToken", "expiresAt", "created_at")
         VALUES ($1, $2, now() + interval '2 days', $3)`,
        [user.id, token, signedInAt],
      );
    await insert('token-a', '2026-01-02 03:04:05');
    await insert('token-b', '2026-01-02 03:04:05');
    await insert('token-b', '2026-01-02 03:04:06');

    await test.dataSource.query(sql);

    const rows = await test.dataSource.query<object[]>(
      'SELECT *, "lastUsedAt" = "created_at" AS "isFilled" FROM "iam_sessions"',
    );
    expect(rows).toHaveLength(2);
    expect(rows).toEqual([
      expect.objectContaining({ isFilled: true }),
      expect.objectContaining({ isFilled: true }),
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/token-[ab]/);
    for (const token of ['token-a', 'token-b']) {
      expect(
        await statusOf(await refreshed({ ...user, refreshToken: token })),
      ).toBe(200);
    }

    await test.dataSource.query('DELETE FROM "iam_users" WHERE "id" = $1', [
      user.id,
    ]);
    expect(await sessions().countBy({ userId: user.id })).toBe(0);
  });
});
