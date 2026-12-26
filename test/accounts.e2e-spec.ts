import { randomUUID } from 'crypto';
import { SystemRole } from '../src/contexts/iam/domain/enums/system-role.enum';
import { AuditLogEntity } from '../src/contexts/iam/infrastructure/entities/audit-log.entity';
import { RoleEntity } from '../src/contexts/iam/infrastructure/entities/role.entity';
import { SessionEntity } from '../src/contexts/iam/infrastructure/entities/session.entity';
import { UserRoleEntity } from '../src/contexts/iam/infrastructure/entities/user-role.entity';
import { UserEntity } from '../src/contexts/iam/infrastructure/entities/user.entity';
import { ActivityType } from '../src/contexts/progress/domain/enums/progress.enum';
import { ActivityEntity } from '../src/contexts/progress/infrastructure/entities/activity.entity';
import { LearningProfileEntity } from '../src/contexts/progress/infrastructure/entities/learning-profile.entity';
import { FILE_STORAGE } from '../src/shared/application/ports/file-storage';
import type { IFileStorage } from '../src/shared/application/ports/file-storage';
import { Permission } from '../src/shared/constants/enums';
import { addDays, toDayInZone } from '../src/shared/utils';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const USERS = '/api/admin/users';
const SUPPORT = [
  Permission.USER_READ,
  Permission.USER_READ_CONTACT,
  Permission.USER_UPDATE,
  Permission.USER_LOCK,
  Permission.USER_REVOKE_SESSIONS,
];

type Person = SignedInUser & { email: string };
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

describe('Managing people (e2e)', () => {
  let test: TestApp;
  let admin: Person;
  let support: Person;
  let deleteFile: jest.SpyInstance;

  beforeAll(async () => {
    test = await createTestApp();
    deleteFile = jest.spyOn(
      test.app.get<IFileStorage>(FILE_STORAGE, { strict: false }),
      'deleteFile',
    );
    admin = await newAdmin();
    support = await newStaff(SUPPORT);
  });

  beforeEach(() => deleteFile.mockReset().mockResolvedValue(undefined));

  afterAll(async () => {
    jest.restoreAllMocks();
    await test?.close();
  });

  const repository = <T extends object>(entity: new () => T) =>
    test.dataSource.getRepository(entity);
  const users = () => repository(UserEntity);
  const logs = (targetId: string) =>
    repository(AuditLogEntity).find({
      where: { targetId },
      order: { createdAt: 'ASC' },
    });
  const newPerson = async (
    changes: Partial<UserEntity> = {},
  ): Promise<Person> => {
    const email = `${randomUUID()}@example.com`;
    const person = { ...(await test.signIn(email)), email };
    if (Object.keys(changes).length > 0) {
      await users().update(person.id, changes);
    }
    return person;
  };
  const give = async (person: Person, roleId: string) => {
    await repository(UserRoleEntity).insert({ userId: person.id, roleId });
    return person;
  };
  const newAdmin = async () => {
    const role = await repository(RoleEntity).findOneByOrFail({
      code: SystemRole.ADMIN,
    });
    return give(await newPerson(), role.id);
  };
  const newStaff = async (permissions: Permission[]) => {
    const roles = repository(RoleEntity);
    const name = randomUUID();
    const role = await roles.save(
      roles.create({ name: { en: name, vi: name }, permissions }),
    );
    return give(await newPerson(), role.id);
  };
  const call = async (
    caller: Person,
    method: Method,
    url: string,
    payload?: object,
  ) => {
    const response = await test.app.inject({
      method,
      url,
      payload,
      headers: { ...caller.headers, 'x-forwarded-for': randomAddress() },
    });
    const { code, data } = response.json<{ code: string; data: unknown }>();
    return {
      status: response.statusCode,
      code,
      data,
      raw: response.body,
      headers: response.headers,
    };
  };
  const find = async (query: string) => {
    const { status, data } = await call(admin, 'GET', `${USERS}?${query}`);
    expect(status).toBe(200);
    return (data as { items: { id: string }[] }).items.map(({ id }) => id);
  };

  it('should show people without contact details (AC-313)', async () => {
    const person = await newPerson({ fullName: 'Hoa', phone: '+84901234567' });

    const list = await call(
      support,
      'GET',
      `${USERS}?search=${encodeURIComponent(person.email)}`,
    );
    const detail = await call(support, 'GET', `${USERS}/${person.id}`);

    const summary = {
      id: person.id,
      fullName: 'Hoa',
      avatarUrl: null,
      maskedEmail: `${person.email[0]}***@example.com`,
      createdAt: expect.any(String) as string,
      isLocked: false,
      isStaff: false,
    };
    expect(list.data).toMatchObject({ items: [summary] });
    expect(
      Object.keys((list.data as { items: object[] }).items[0]).sort(),
    ).toEqual(Object.keys(summary).sort());
    expect(detail.data).toEqual({
      ...summary,
      authProvider: 'EMAIL',
      timeZone: 'Asia/Ho_Chi_Minh',
      lockedAt: null,
      lockedReason: null,
    });
    expect(list.raw + detail.raw).not.toMatch(
      /84901234567|ipAddress|userAgent|token|StorageKey/i,
    );
    expect(list.raw + detail.raw).not.toContain(person.email);
  });

  it('should find an email only when it is whole (AC-314)', async () => {
    const person = await newPerson({ fullName: 'Nguyễn Hoa 100%' });
    const search = (text: string) => find(`search=${encodeURIComponent(text)}`);

    await expect(search(person.email.toUpperCase())).resolves.toEqual([
      person.id,
    ]);
    await expect(search(person.email.slice(1))).resolves.toEqual([]);
    await expect(search(person.email.split('@')[0])).resolves.toEqual([]);
    await expect(search('@example.com')).resolves.toEqual([]);
    await expect(search(' nguyễn hoa 100% ')).resolves.toEqual([person.id]);
    await expect(search('hoa_100')).resolves.toEqual([]);
  });

  it('should filter and sort, and hide deleted accounts', async () => {
    const mark = randomUUID();
    const joined = (day: string) => new Date(`${day}T00:00:00Z`);
    const first = await newPerson({
      fullName: `${mark} B`,
      createdAt: joined('2020-01-01'),
    });
    const second = await newPerson({
      fullName: `${mark} A`,
      createdAt: joined('2020-01-02'),
      lockedAt: new Date(),
    });
    const deleted = await newPerson({
      fullName: `${mark} C`,
      deletedAt: new Date(),
    });
    const list = (query: string) => find(`search=${mark}&${query}`);

    await expect(list('')).resolves.toEqual([second.id, first.id]);
    await expect(list('sort=createdAt')).resolves.toEqual([
      first.id,
      second.id,
    ]);
    await expect(list('sort=fullName')).resolves.toEqual([second.id, first.id]);
    await expect(list('sort=-fullName')).resolves.toEqual([
      first.id,
      second.id,
    ]);
    await expect(list('status=ACTIVE')).resolves.toEqual([first.id]);
    await expect(list('status=LOCKED')).resolves.toEqual([second.id]);
    await expect(
      list('joinedFrom=2020-01-01T00:00:00Z&joinedTo=2020-01-02T00:00:00Z'),
    ).resolves.toEqual([first.id]);

    const requests: [Method, string, object?][] = [
      ['GET', ''],
      ['GET', '/progress'],
      ['POST', '/contact-views'],
      ['PUT', '', { fullName: 'New' }],
      ['POST', '/lock', { reason: 'OTHER' }],
      ['DELETE', '/lock'],
      ['POST', '/session-revocations'],
    ];
    for (const [method, path, payload] of requests) {
      await expect(
        call(admin, method, `${USERS}/${deleted.id}${path}`, payload),
      ).resolves.toMatchObject({ status: 404, code: 'AUTH_USER_NOT_FOUND' });
    }
  });

  it.each([
    'sort=email',
    'status=DELETED',
    'limit=101',
    'joinedFrom=x',
    'joinedFrom=2020-01-02&joinedTo=2020-01-01',
  ])('should refuse the filter %s', async (query) => {
    await expect(
      call(admin, 'GET', `${USERS}?${query}`),
    ).resolves.toMatchObject({ status: 400 });
  });

  it('should log each view of contact details without them (AC-315)', async () => {
    const person = await newPerson({ phone: '+84901234567' });

    const view = await call(
      support,
      'POST',
      `${USERS}/${person.id}/contact-views`,
    );

    expect(view).toMatchObject({
      status: 201,
      data: { email: person.email, phone: '+84901234567' },
    });
    expect(view.headers['cache-control']).toBe('no-store');
    const rows = await logs(person.id);
    expect(rows).toMatchObject([
      { action: 'user.read-contact', actorId: support.id, targetLabel: null },
    ]);
    expect(JSON.stringify(rows)).not.toContain(person.email);
    expect(JSON.stringify(rows)).not.toContain('84901234567');
  });

  it('should summarize learning for those who may see it (AC-316)', async () => {
    const person = await newPerson();
    const url = `${USERS}/${person.id}/progress`;
    await expect(call(support, 'GET', url)).resolves.toMatchObject({
      status: 403,
    });
    const viewer = await newStaff([Permission.USER_READ_PROGRESS]);
    await expect(call(viewer, 'GET', url)).resolves.toMatchObject({
      status: 200,
      data: {
        currentStreak: 0,
        longestStreak: 0,
        totalXpEarned: 0,
        dueToday: 0,
        studyDays: [],
      },
    });

    const today = toDayInZone(new Date(), 'Asia/Ho_Chi_Minh');
    const oldDays = [-60, -59, -58].map((offset) => addDays(today, offset));
    const recentDays = [-29, -1, 0].map((offset) => addDays(today, offset));
    await repository(ActivityEntity).insert(
      [...oldDays, addDays(today, -30), ...recentDays].map((localDate) => ({
        userId: person.id,
        localDate,
        type: ActivityType.FLASHCARD_REVIEWED,
        title: 'Reviewed flashcards',
        description: '',
        xpEarned: 10,
      })),
    );
    await repository(LearningProfileEntity).insert({
      userId: person.id,
      streak: 2,
      lastActivityDate: today,
      totalXpEarned: 70,
    });

    const { data } = await call(viewer, 'GET', url);
    const overview = await call(
      person,
      'GET',
      '/api/vocabulary/words/overview',
    );
    expect(data).toEqual({
      currentStreak: 2,
      longestStreak: 3,
      totalXpEarned: 70,
      memoryLevels: (overview.data as { memoryLevels: unknown }).memoryLevels,
      dueToday: 0,
      studyDays: recentDays,
    });
  });

  it('should lock at once in every session, and unlock (AC-317, AC-318)', async () => {
    const person = await newPerson({ fullName: 'Hoa' });
    const other = await test.signIn(person.email);
    const url = `${USERS}/${person.id}/lock`;
    const me = (headers: SignedInUser['headers']) =>
      test.app
        .inject({ url: '/api/iam/me', headers })
        .then(({ statusCode }) => statusCode);

    for (const reason of ['ABUSE', 'OTHER']) {
      await expect(
        call(support, 'POST', url, { reason }),
      ).resolves.toMatchObject({ status: 201 });
    }

    await expect(me(person.headers)).resolves.toBe(401);
    await expect(me(other.headers)).resolves.toBe(401);
    await expect(test.signIn(person.email)).rejects.toThrow(
      'AUTH_ACCOUNT_LOCKED',
    );
    await expect(
      repository(SessionEntity).countBy({ userId: person.id }),
    ).resolves.toBe(0);
    await expect(
      call(admin, 'GET', `${USERS}/${person.id}`),
    ).resolves.toMatchObject({
      data: {
        isLocked: true,
        lockedReason: 'ABUSE',
        lockedAt: expect.any(String) as string,
      },
    });

    for (let count = 0; count < 2; count++) {
      await expect(call(support, 'DELETE', url)).resolves.toMatchObject({
        status: 200,
      });
    }
    await expect(
      users().findOneByOrFail({ id: person.id }),
    ).resolves.toMatchObject({
      fullName: 'Hoa',
      lockedAt: null,
      lockedReason: null,
    });
    await expect(me(person.headers)).resolves.toBe(401);
    await expect(test.signIn(person.email)).resolves.toMatchObject({
      id: person.id,
    });
    await expect(logs(person.id)).resolves.toMatchObject([
      {
        action: 'user.lock',
        before: { isLocked: false, lockedReason: null },
        after: { isLocked: true, lockedReason: 'ABUSE' },
      },
      {
        action: 'user.unlock',
        before: { isLocked: true, lockedReason: 'ABUSE' },
        after: { isLocked: false, lockedReason: null },
      },
    ]);
  });

  it('should let only an admin manage staff (AC-319)', async () => {
    const staff = await newStaff([Permission.MEDIA_READ]);
    const requests: [Method, string, object?][] = [
      ['PUT', '', { fullName: 'New' }],
      ['POST', '/lock', { reason: 'ABUSE' }],
      ['DELETE', '/lock'],
      ['POST', '/session-revocations'],
    ];

    for (const [method, path, payload] of requests) {
      const url = `${USERS}/${staff.id}${path}`;
      await expect(call(support, method, url, payload)).resolves.toMatchObject({
        status: 403,
        code: 'IAM_PRIVILEGE_EXCEEDED',
      });
    }
    await expect(logs(staff.id)).resolves.toEqual([]);
    await expect(
      call(admin, 'GET', `${USERS}/${staff.id}`),
    ).resolves.toMatchObject({ data: { isStaff: true, isLocked: false } });
    await expect(
      call(admin, 'POST', `${USERS}/${staff.id}/lock`, { reason: 'ABUSE' }),
    ).resolves.toMatchObject({ status: 201 });
  });

  it('should refuse to lock oneself and keep one active admin (AC-320)', async () => {
    const second = await newAdmin();
    const lock = (caller: Person, target: Person) =>
      call(caller, 'POST', `${USERS}/${target.id}/lock`, { reason: 'OTHER' });
    for (const caller of [admin, support]) {
      for (const id of [caller.id, caller.id.toUpperCase()]) {
        await expect(lock(caller, { ...caller, id })).resolves.toMatchObject({
          status: 403,
          code: 'IAM_SELF_LOCK',
        });
      }
    }

    const answers = await Promise.all([
      lock(admin, second),
      lock(second, admin),
    ]);

    const statuses = answers.map(({ status }) => status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect([401, 403]).toContain(statuses.find((status) => status !== 201));
    const winner = statuses[0] === 201 ? admin : second;
    const loser = winner === admin ? second : admin;
    await expect(
      call(winner, 'DELETE', `${USERS}/${loser.id}/lock`),
    ).resolves.toMatchObject({ status: 200 });
    admin = winner;
  });

  it('should sign a person out everywhere (AC-321)', async () => {
    const person = await newPerson();
    const url = `${USERS}/${person.id}/session-revocations`;

    for (let count = 0; count < 2; count++) {
      await expect(call(support, 'POST', url)).resolves.toMatchObject({
        status: 201,
      });
    }

    await expect(call(person, 'GET', '/api/iam/me')).resolves.toMatchObject({
      status: 401,
    });
    const refresh = await test.app.inject({
      method: 'POST',
      url: '/api/iam/refresh',
      headers: { 'x-forwarded-for': randomAddress() },
      payload: { refreshToken: person.refreshToken },
    });
    expect(refresh.statusCode).toBe(401);
    const again = { ...(await test.signIn(person.email)), email: person.email };
    await expect(call(again, 'GET', '/api/iam/me')).resolves.toMatchObject({
      status: 200,
    });
    await expect(logs(person.id)).resolves.toMatchObject([
      { action: 'user.revoke-sessions', after: { endedSessions: 1 } },
    ]);
  });

  it('should be closed to roles without user permissions (AC-322)', async () => {
    const marketing = await newStaff([
      Permission.BANNER_READ,
      Permission.CAMPAIGN_READ,
      Permission.VOCABULARY_READ,
    ]);
    const url = `${USERS}/${support.id}`;
    const requests: [Method, string, object?][] = [
      ['GET', USERS],
      ['GET', url],
      ['GET', `${url}/progress`],
      ['POST', `${url}/contact-views`],
      ['PUT', url, { fullName: 'New' }],
      ['POST', `${url}/lock`, { reason: 'ABUSE' }],
      ['DELETE', `${url}/lock`],
      ['POST', `${url}/session-revocations`],
    ];
    for (const [method, path, payload] of requests) {
      await expect(
        call(marketing, method, path, payload),
      ).resolves.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    }
  });

  it('should correct a name, show it at once and keep it out of the log', async () => {
    const person = await newPerson({ fullName: 'Bad name' });
    const url = `${USERS}/${person.id}`;
    await call(person, 'GET', '/api/iam/me');

    for (const fullName of [' New name ', 'New name']) {
      await expect(
        call(support, 'PUT', url, { fullName }),
      ).resolves.toMatchObject({ status: 200 });
    }

    await expect(call(person, 'GET', '/api/iam/me')).resolves.toMatchObject({
      data: { fullName: 'New name' },
    });
    const rows = await logs(person.id);
    expect(rows).toMatchObject([
      { action: 'user.update', after: { fullName: '[changed]' } },
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/bad name|new name/i);

    for (const payload of [
      { fullName: '  ' },
      { fullName: null },
      { fullName: 'x'.repeat(101) },
      { removeAvatar: 'yes' },
    ]) {
      await expect(call(support, 'PUT', url, payload)).resolves.toMatchObject({
        status: 400,
      });
    }
    await expect(
      call(support, 'POST', `${url}/lock`, { reason: 'BORED' }),
    ).resolves.toMatchObject({ status: 400 });
  });

  it('should delete only the picture of the account (AC-573)', async () => {
    const picture = () => {
      const avatarStorageKey = `avatars/${randomUUID()}.png`;
      return {
        avatarStorageKey,
        avatarUrl: `https://files.example.com/${avatarStorageKey}`,
      };
    };
    const owned = picture();
    const owner = await newPerson(owned);
    const typed = await newPerson({ avatarUrl: owned.avatarUrl });
    const remove = (person: Person) =>
      call(support, 'PUT', `${USERS}/${person.id}`, { removeAvatar: true });

    await expect(remove(typed)).resolves.toMatchObject({ status: 200 });
    expect(deleteFile).not.toHaveBeenCalled();

    deleteFile.mockImplementation(async () => {
      await expect(
        users().findOneByOrFail({ id: owner.id }),
      ).resolves.toMatchObject({ avatarUrl: null, avatarStorageKey: null });
      throw new Error('storage is down');
    });
    await expect(remove(owner)).resolves.toMatchObject({ status: 200 });
    expect(deleteFile.mock.calls).toEqual(
      Array.from({ length: 3 }, () => [owned.avatarStorageKey]),
    );
    await expect(logs(owner.id)).resolves.toMatchObject([
      { action: 'user.update', after: { avatar: '[changed]' } },
    ]);

    deleteFile.mockReset().mockResolvedValue(undefined);
    const own = picture();
    const learner = await newPerson(own);
    const save = (avatarUrl: string | null) =>
      call(learner, 'PUT', '/api/iam/profile', { avatarUrl });
    await expect(save(own.avatarUrl)).resolves.toMatchObject({ status: 200 });
    expect(deleteFile).not.toHaveBeenCalled();
    await expect(save('https://example.com/me.png')).resolves.toMatchObject({
      status: 200,
    });
    await expect(save(own.avatarUrl)).resolves.toMatchObject({ status: 200 });
    await expect(save(null)).resolves.toMatchObject({ status: 200 });
    expect(deleteFile.mock.calls).toEqual([[own.avatarStorageKey]]);
  });
});
