import { randomUUID } from 'crypto';
import { SystemRole } from '../src/contexts/iam/domain/enums/system-role.enum';
import {
  grantAdmin,
  listAdmins,
} from '../src/contexts/iam/infrastructure/cli/admin-accounts';
import { AuditLogEntity } from '../src/contexts/iam/infrastructure/entities/audit-log.entity';
import { RoleEntity } from '../src/contexts/iam/infrastructure/entities/role.entity';
import { SessionEntity } from '../src/contexts/iam/infrastructure/entities/session.entity';
import { UserRoleEntity } from '../src/contexts/iam/infrastructure/entities/user-role.entity';
import { UserEntity } from '../src/contexts/iam/infrastructure/entities/user.entity';
import { WordEntity } from '../src/contexts/vocabulary/infrastructure/entities/word.entity';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const WORDS = '/api/vocabulary/words';
const ADMIN_WORDS = '/api/admin/vocabulary/words';

describe('Access control (e2e)', () => {
  let test: TestApp;
  let wordId: string;

  beforeAll(async () => {
    test = await createTestApp();
    const word = await test.dataSource
      .getRepository(WordEntity)
      .save({ term: `apple-${randomUUID()}` });
    wordId = word.id;
  });

  afterAll(() => test?.close());

  const newEmail = () => `${randomUUID()}@example.com`;
  const roleId = async (code: SystemRole) =>
    (await test.dataSource.getRepository(RoleEntity).findOneByOrFail({ code }))
      .id;
  const assign = async (user: SignedInUser, code: SystemRole) =>
    test.dataSource
      .getRepository(UserRoleEntity)
      .insert({ userId: user.id, roleId: await roleId(code) });
  const unassign = async (user: SignedInUser, code: SystemRole) =>
    test.dataSource
      .getRepository(UserRoleEntity)
      .delete({ userId: user.id, roleId: await roleId(code) });
  const signInAs = async (...codes: SystemRole[]) => {
    const user = await test.signIn(newEmail());
    for (const code of codes) await assign(user, code);
    return user;
  };

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    user?: SignedInUser,
    payload?: object,
  ) =>
    test.app.inject({
      method,
      url,
      payload,
      headers: { ...user?.headers, 'x-forwarded-for': randomAddress() },
    });
  const editWord = (user?: SignedInUser) =>
    call('POST', `${ADMIN_WORDS}/bulk-level`, user, {
      selection: { ids: [wordId] },
      cefrLevel: 'B1',
    });
  const deleteMissingWord = (user?: SignedInUser) =>
    call('DELETE', `${WORDS}/${randomUUID()}`, user);

  it('should answer 401 to a guest and 403 to a learner on a protected endpoint', async () => {
    const guest = await editWord();
    const learner = await editWord(await signInAs());

    expect(guest.statusCode).toBe(401);
    expect(learner.statusCode).toBe(403);
    expect(learner.json()).toMatchObject({ code: 'FORBIDDEN' });
    const word = await test.dataSource
      .getRepository(WordEntity)
      .findOneByOrFail({ id: wordId });
    expect(word.cefrLevel).toBeNull();
  });

  it.each([
    [[SystemRole.CONTENT], 201, 403],
    [[SystemRole.CS], 403, 403],
    [[SystemRole.MARKETING], 403, 403],
    [[SystemRole.CS, SystemRole.CONTENT], 201, 403],
    [[SystemRole.ADMIN], 201, 404],
  ])(
    'should answer %p with %i for a word edit and %i for a delete',
    async (codes, editStatus, deleteStatus) => {
      const user = await signInAs(...codes);

      expect((await editWord(user)).statusCode).toBe(editStatus);
      expect((await deleteMissingWord(user)).statusCode).toBe(deleteStatus);
    },
  );

  it('should apply a role change on the next request of an open session', async () => {
    const user = await signInAs(SystemRole.CONTENT);
    expect((await editWord(user)).statusCode).toBe(201);

    await unassign(user, SystemRole.CONTENT);
    expect((await editWord(user)).statusCode).toBe(403);

    await assign(user, SystemRole.CONTENT);
    expect((await editWord(user)).statusCode).toBe(201);
  });

  it('should list the access of the caller', async () => {
    const learner = await call('GET', '/api/iam/me/access', await signInAs());
    const admin = await call(
      'GET',
      '/api/iam/me/access',
      await signInAs(SystemRole.ADMIN),
    );

    expect(learner.json()).toMatchObject({
      data: { isAdmin: false, roles: [], permissions: [] },
    });
    expect(learner.headers['cache-control']).toBe('no-store');
    const { data } = admin.json<{
      data: { isAdmin: boolean; permissions: string[] };
    }>();
    expect(data.isAdmin).toBe(true);
    expect(data.permissions).toHaveLength(49);
  });

  it('should not return a role in the profile', async () => {
    const response = await call(
      'GET',
      '/api/iam/me',
      await signInAs(SystemRole.ADMIN),
    );

    expect(response.statusCode).toBe(200);
    expect(response.json<{ data: object }>().data).not.toHaveProperty('role');
  });

  it('should read the access in exactly one query', async () => {
    const user = await signInAs(SystemRole.CONTENT, SystemRole.CS);
    const runner = jest.spyOn(test.dataSource, 'createQueryRunner');

    // A malformed id stops the request right after the guards.
    const response = await call('PUT', `${ADMIN_WORDS}/abc`, user, {});

    expect(response.statusCode).toBe(400);
    expect(runner).toHaveBeenCalledTimes(1);
    runner.mockRestore();
  });

  describe('locked and deleted accounts', () => {
    const update = (id: string, values: Partial<UserEntity>) =>
      test.dataSource.getRepository(UserEntity).update({ id }, values);
    const sendCode = async (email: string) => {
      const response = await call(
        'POST',
        '/api/iam/email-otp/send',
        undefined,
        {
          email,
        },
      );
      expect(response.statusCode).toBe(201);
    };
    const login = (email: string, otp?: string) =>
      call('POST', '/api/iam/login', undefined, { email, otp });

    it('should stop a locked account and tell why only after a right code', async () => {
      const email = newEmail();
      const user = await test.signIn(email);
      await update(user.id, { lockedAt: new Date() });

      const signedIn = await call('GET', '/api/iam/me', user);
      const refresh = await call('POST', '/api/iam/refresh', undefined, {
        refreshToken: user.refreshToken,
      });
      await sendCode(email);
      const code = test.emails.codes.get(email);
      const wrong = await login(email, code === '111111' ? '222222' : '111111');
      const right = await login(email, code);

      expect([signedIn.statusCode, refresh.statusCode]).toEqual([401, 401]);
      expect(refresh.json()).toMatchObject({
        code: 'AUTH_INVALID_CREDENTIALS',
      });
      expect(wrong.json()).toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
      expect(right.statusCode).toBe(403);
      expect(right.json()).toMatchObject({ code: 'AUTH_ACCOUNT_LOCKED' });
      const sessions = await test.dataSource
        .getRepository(SessionEntity)
        .countBy({ userId: user.id });
      expect(sessions).toBe(1);
    });

    it('should stop a deleted account', async () => {
      const email = newEmail();
      const user = await test.signIn(email);
      await update(user.id, { deletedAt: new Date() });
      await sendCode(email);

      const signedIn = await call('GET', '/api/iam/me', user);
      const signIn = await login(email, test.emails.codes.get(email));

      expect([signedIn.statusCode, signIn.statusCode]).toEqual([401, 401]);
    });

    it('should not unlock an account by saving its profile', async () => {
      const user = await signInAs();
      await call('PUT', '/api/iam/profile', user, { fullName: 'An' });
      await update(user.id, { lockedAt: new Date() });

      await call('PUT', '/api/iam/profile', user, { fullName: 'Binh' });

      const stored = await test.dataSource
        .getRepository(UserEntity)
        .findOneByOrFail({ id: user.id });
      expect(stored.fullName).toBe('An');
      expect(stored.lockedAt).not.toBeNull();
    });
  });

  describe('admin commands', () => {
    beforeEach(() => test.dataSource.getRepository(UserRoleEntity).deleteAll());

    const grant = (email: string, additional = false) =>
      test.dataSource.transaction((manager) =>
        grantAdmin(manager, { email, additional }),
      );
    const countAdmins = () =>
      test.dataSource.getRepository(UserRoleEntity).count();

    it('should grant the first admin, who can work at once', async () => {
      const email = newEmail();
      const user = await test.signIn(email);

      await grant(email);

      expect((await editWord(user)).statusCode).toBe(201);
      const logs = await test.dataSource
        .getRepository(AuditLogEntity)
        .findBy({ targetId: user.id });
      expect(logs).toEqual([
        expect.objectContaining({
          actorType: 'SYSTEM',
          actorId: null,
          action: 'role.assign',
          targetLabel: null,
        }),
      ]);
      await expect(
        test.dataSource.transaction((manager) => listAdmins(manager)),
      ).resolves.toEqual([`${email} (active)`]);
    });

    it.each([
      ['has no account', () => Promise.resolve()],
      [
        'is locked',
        async (email: string) => {
          const { id } = await test.signIn(email);
          await test.dataSource
            .getRepository(UserEntity)
            .update({ id }, { lockedAt: new Date() });
        },
      ],
      [
        'is deleted',
        async (email: string) => {
          const { id } = await test.signIn(email);
          await test.dataSource
            .getRepository(UserEntity)
            .update({ id }, { deletedAt: new Date() });
        },
      ],
    ])('should refuse an email that %s', async (_label, arrange) => {
      const email = newEmail();
      await arrange(email);

      await expect(grant(email)).rejects.toThrow();
      expect(await countAdmins()).toBe(0);
    });

    it('should need --additional when an active admin exists', async () => {
      const [first, second] = [newEmail(), newEmail()];
      await test.signIn(first);
      await test.signIn(second);
      await grant(first);

      await expect(grant(first)).resolves.toEqual([
        expect.stringContaining('already an admin'),
      ]);
      await expect(grant(second)).rejects.toThrow('--additional');
      expect(await countAdmins()).toBe(1);

      await grant(second, true);
      expect(await countAdmins()).toBe(2);
    });

    it('should grant only one admin when two commands run at once', async () => {
      const emails = [newEmail(), newEmail()];
      for (const email of emails) await test.signIn(email);

      const results = await Promise.allSettled(
        emails.map((email) => grant(email)),
      );

      expect(results.map(({ status }) => status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(await countAdmins()).toBe(1);
    });
  });
});
