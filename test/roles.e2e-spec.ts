import { randomUUID } from 'crypto';
import { ACCESS_CHANGE_REPOSITORY } from '../src/contexts/iam/application/ports/access-change.repository';
import type { IAccessChangeRepository } from '../src/contexts/iam/application/ports/access-change.repository';
import {
  RoleResponseDto,
  StaffListResponseDto,
} from '../src/contexts/iam/application/responses/role.response.dto';
import { SystemRole } from '../src/contexts/iam/domain/enums/system-role.enum';
import { AuditLogEntity } from '../src/contexts/iam/infrastructure/entities/audit-log.entity';
import { RoleEntity } from '../src/contexts/iam/infrastructure/entities/role.entity';
import { UserRoleEntity } from '../src/contexts/iam/infrastructure/entities/user-role.entity';
import { UserEntity } from '../src/contexts/iam/infrastructure/entities/user.entity';
import { Permission, PERMISSION_CATALOG } from '../src/shared/constants/enums';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const ROLES = '/api/admin/roles';
const ASSIGNMENTS = '/api/admin/role-assignments';

type Person = SignedInUser & { email: string };

describe('Roles and assignments (e2e)', () => {
  let test: TestApp;
  let admin: Person;
  let adminRoleId: string;

  beforeAll(async () => {
    test = await createTestApp();
    adminRoleId = (await roles().findOneByOrFail({ code: SystemRole.ADMIN }))
      .id;
    admin = await newPerson();
    await give(admin, adminRoleId);
  });

  afterAll(() => test?.close());

  const roles = () => test.dataSource.getRepository(RoleEntity);
  const assignments = () => test.dataSource.getRepository(UserRoleEntity);
  const users = () => test.dataSource.getRepository(UserEntity);
  const logs = (targetId: string) =>
    test.dataSource
      .getRepository(AuditLogEntity)
      .find({ where: { targetId }, order: { createdAt: 'ASC' } });
  const newPerson = async (): Promise<Person> => {
    const email = `${randomUUID()}@example.com`;
    return { ...(await test.signIn(email)), email };
  };
  const give = (person: Person, roleId: string) =>
    assignments().insert({ userId: person.id, roleId });
  const call = async (
    caller: Person,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
  ) => {
    const response = await test.app.inject({
      method,
      url,
      payload,
      headers: { ...caller.headers, 'x-forwarded-for': randomAddress() },
    });
    const body = response.json<{ code: string; data: unknown }>();
    return { status: response.statusCode, code: body.code, data: body.data };
  };
  const content = (permissions: string[], name = randomUUID()) => ({
    name: { en: `Role ${name}`, vi: `Vai ${name}` },
    permissions,
  });
  const createRole = async (permissions: string[], caller = admin) => {
    const { status, data } = await call(
      caller,
      'POST',
      ROLES,
      content(permissions),
    );
    expect(status).toBe(201);
    return (data as { id: string }).id;
  };
  const staffWith = async (...permissions: Permission[]) => {
    const person = await newPerson();
    const roleId = await createRole(permissions);
    await give(person, roleId);
    return { ...person, roleId };
  };
  const assign = (caller: Person, person: Person, roleId: string) =>
    call(caller, 'POST', ASSIGNMENTS, { email: person.email, roleId });
  const unassign = (caller: Person, person: Person, roleId: string) =>
    call(caller, 'DELETE', `${ASSIGNMENTS}/${person.id}/${roleId}`);
  const access = async (person: Person) =>
    (await call(person, 'GET', '/api/iam/me/access')).data;

  it('should give a person exactly the permissions of their role (AC-230, AC-231)', async () => {
    const person = await newPerson();
    const roleId = await createRole([Permission.MEDIA_READ, 'audit.read']);
    expect((await call(person, 'GET', ROLES)).status).toBe(403);

    expect((await assign(admin, person, roleId)).status).toBe(201);
    expect(await access(person)).toMatchObject({
      isAdmin: false,
      permissions: ['media.read', 'audit.read'],
    });

    const edit = { ...content([Permission.ROLE_READ]), version: 1 };
    expect((await call(admin, 'PUT', `${ROLES}/${roleId}`, edit)).status).toBe(
      200,
    );
    expect((await call(person, 'GET', ROLES)).status).toBe(200);

    expect((await unassign(admin, person, roleId)).status).toBe(200);
    expect((await call(person, 'GET', ROLES)).status).toBe(403);
    expect((await logs(person.id)).map(({ action }) => action)).toEqual([
      'role.assign',
      'role.unassign',
    ]);
    expect((await logs(roleId)).map(({ action }) => action)).toEqual([
      'role.create',
      'role.update',
    ]);
  });

  it('should refuse to change own roles whatever the case of the id (AC-235)', async () => {
    const person = await staffWith(Permission.ROLE_ASSIGN);
    const secondAdmin = await newPerson();
    await give(secondAdmin, adminRoleId);

    for (const [caller, roleId] of [
      [person, person.roleId],
      [secondAdmin, adminRoleId],
    ] as const) {
      for (const id of [caller.id, caller.id.toUpperCase()]) {
        await expect(
          call(caller, 'DELETE', `${ASSIGNMENTS}/${id}/${roleId}`),
        ).resolves.toMatchObject({
          status: 403,
          code: 'IAM_SELF_ROLE_CHANGE',
        });
      }
    }
    await expect(
      assignments().countBy([
        { userId: person.id },
        { userId: secondAdmin.id },
      ]),
    ).resolves.toBe(2);
  });

  it('should list the catalog, the admin role first, and member counts', async () => {
    const roleId = await createRole([]);
    await give(await newPerson(), roleId);

    const groups = (await call(admin, 'GET', '/api/admin/permissions'))
      .data as { group: string; permissions: string[] }[];
    const list = (await call(admin, 'GET', ROLES)).data as RoleResponseDto[];

    expect(groups.flatMap(({ permissions }) => permissions)).toEqual(
      PERMISSION_CATALOG,
    );
    expect(groups[0].group).toBe('vocabulary');
    expect(list[0]).toMatchObject({
      code: 'ADMIN',
      isProtected: true,
      permissions: PERMISSION_CATALOG,
    });
    expect(list.find(({ id }) => id === roleId)).toMatchObject({
      code: null,
      isProtected: false,
      memberCount: 1,
      version: 1,
      description: null,
    });
    const names = list.slice(1).map(({ name }) => name.en?.toLowerCase() ?? '');
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
  });

  it('should protect the admin role (AC-232)', async () => {
    const edit = await call(admin, 'PUT', `${ROLES}/${adminRoleId}`, {
      ...content([]),
      version: 1,
    });
    const removal = await call(admin, 'DELETE', `${ROLES}/${adminRoleId}`);

    expect([edit, removal]).toMatchObject([
      { status: 403, code: 'IAM_ROLE_PROTECTED' },
      { status: 403, code: 'IAM_ROLE_PROTECTED' },
    ]);
  });

  it('should delete a role only when nobody has it (AC-233)', async () => {
    const roleId = await createRole([]);
    const person = await newPerson();
    await give(person, roleId);

    expect(await call(admin, 'DELETE', `${ROLES}/${roleId}`)).toMatchObject({
      status: 409,
      code: 'IAM_ROLE_IN_USE',
    });
    expect(await roles().existsBy({ id: roleId })).toBe(true);

    await unassign(admin, person, roleId);
    expect((await call(admin, 'DELETE', `${ROLES}/${roleId}`)).status).toBe(
      200,
    );
    expect(await call(admin, 'DELETE', `${ROLES}/${roleId}`)).toMatchObject({
      status: 404,
      code: 'IAM_ROLE_NOT_FOUND',
    });
  });

  it('should keep the first of two edits of one version (AC-234)', async () => {
    const roleId = await createRole([]);
    const edits = [content(['media.read']), content(['audit.read'])];

    const results = await Promise.all(
      edits.map((edit) =>
        call(admin, 'PUT', `${ROLES}/${roleId}`, { ...edit, version: 1 }),
      ),
    );

    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(results.find(({ status }) => status === 409)?.code).toBe(
      'IAM_ROLE_VERSION_CONFLICT',
    );
    const saved = await roles().findOneByOrFail({ id: roleId });
    const winner = edits[results.findIndex(({ status }) => status === 200)];
    expect(saved).toMatchObject({ ...winner, version: 2 });
  });

  it('should write nothing when an edit changes nothing', async () => {
    const same = content(['audit.read', 'media.read']);
    const { data } = await call(admin, 'POST', ROLES, same);
    const { id } = data as { id: string };

    const { status } = await call(admin, 'PUT', `${ROLES}/${id}`, {
      ...same,
      permissions: ['media.read', 'audit.read'],
      description: { en: '  ' },
      version: 1,
    });

    expect(status).toBe(200);
    expect((await roles().findOneByOrFail({ id })).version).toBe(1);
    expect(await logs(id)).toHaveLength(1);
  });

  it('should refuse a name that another role has, ignoring case', async () => {
    const taken = content([]);
    await call(admin, 'POST', ROLES, taken);

    const result = await call(admin, 'POST', ROLES, {
      ...content([]),
      name: { en: 'Free name', vi: taken.name.vi.toUpperCase() },
    });

    expect(result).toMatchObject({ status: 409, code: 'IAM_ROLE_NAME_TAKEN' });
  });

  it('should refuse to change the own roles of anyone (AC-235)', async () => {
    const staff = await staffWith(Permission.ROLE_ASSIGN);
    const roleId = await createRole([]);

    for (const result of [
      await assign(admin, admin, roleId),
      await unassign(admin, admin, adminRoleId),
      await assign(staff, staff, roleId),
      await unassign(staff, staff, staff.roleId),
    ]) {
      expect(result).toMatchObject({
        status: 403,
        code: 'IAM_SELF_ROLE_CHANGE',
      });
    }
  });

  it('should let staff assign only roles within their permissions (AC-236)', async () => {
    const staff = await staffWith(Permission.ROLE_ASSIGN, Permission.USER_READ);
    const person = await newPerson();
    const within = await createRole(['user.read']);
    const beyond = await createRole(['user.read', 'user.lock']);
    const exceeded = { status: 403, code: 'IAM_PRIVILEGE_EXCEEDED' };

    expect(await assign(staff, person, adminRoleId)).toMatchObject(exceeded);
    expect(await assign(staff, person, beyond)).toMatchObject(exceeded);
    expect(await unassign(staff, admin, adminRoleId)).toMatchObject(exceeded);
    expect((await assign(staff, person, within)).status).toBe(201);
    expect(await assignments().countBy({ userId: person.id })).toBe(1);
  });

  it('should not treat every permission as the admin role', async () => {
    const staff = await staffWith(...PERMISSION_CATALOG);

    expect(await assign(staff, await newPerson(), adminRoleId)).toMatchObject({
      status: 403,
      code: 'IAM_PRIVILEGE_EXCEEDED',
    });
  });

  it('should let staff edit only roles within their permissions that they do not have (AC-237)', async () => {
    const staff = await staffWith(
      Permission.ROLE_CREATE,
      Permission.ROLE_UPDATE,
      Permission.ROLE_DELETE,
    );
    const within = await createRole(['role.update']);
    const beyond = await createRole(['setting.update']);
    const edit = (roleId: string, permissions: string[]) =>
      call(staff, 'PUT', `${ROLES}/${roleId}`, {
        ...content(permissions),
        version: 1,
      });
    const exceeded = { status: 403, code: 'IAM_PRIVILEGE_EXCEEDED' };

    expect(await edit(within, ['setting.update'])).toMatchObject(exceeded);
    expect(await edit(beyond, [])).toMatchObject(exceeded);
    expect(await call(staff, 'DELETE', `${ROLES}/${beyond}`)).toMatchObject(
      exceeded,
    );
    expect(
      await call(staff, 'POST', ROLES, content(['setting.update'])),
    ).toMatchObject(exceeded);
    expect(await edit(staff.roleId, [])).toMatchObject({
      status: 403,
      code: 'IAM_SELF_ROLE_CHANGE',
    });
    expect((await edit(within, ['role.delete'])).status).toBe(200);
  });

  it('should keep one admin when two remove each other at once (AC-238)', async () => {
    const pair = [await newPerson(), await newPerson()];
    const others = await assignments().findBy({ roleId: adminRoleId });
    await assignments().remove(others);
    try {
      for (let round = 0; round < 50; round++) {
        await assignments().delete({ roleId: adminRoleId });
        await Promise.all(pair.map((person) => give(person, adminRoleId)));

        const results = await Promise.all([
          unassign(pair[0], pair[1], adminRoleId),
          unassign(pair[1], pair[0], adminRoleId),
        ]);

        expect(results.map(({ status }) => status).sort()).toEqual([200, 403]);
        expect(await assignments().countBy({ roleId: adminRoleId })).toBe(1);
      }
    } finally {
      await assignments().delete({ roleId: adminRoleId });
      await give(admin, adminRoleId);
    }
  });

  it('should undo a change that leaves no active admin (AC-239)', async () => {
    const locked = await newPerson();
    await give(locked, adminRoleId);
    await users().update(locked.id, { lockedAt: new Date() });
    const changes = test.app.get<IAccessChangeRepository>(
      ACCESS_CHANGE_REPOSITORY,
      { strict: false },
    );

    const result = changes.run(admin.id, Permission.ROLE_ASSIGN, (change) =>
      change.unassignRole(admin.id, adminRoleId),
    );

    await expect(result).rejects.toMatchObject({
      code: 'IAM_LAST_ADMIN',
      httpStatus: 409,
    });
    expect(await access(admin)).toMatchObject({ isAdmin: true });
    expect((await unassign(admin, locked, adminRoleId)).status).toBe(200);
  });

  it('should assign once when two requests arrive at once (AC-240)', async () => {
    const person = await newPerson();
    const roleId = await createRole([]);

    const results = await Promise.all([
      assign(admin, person, roleId),
      assign(admin, person, roleId),
    ]);

    expect(results.map(({ status }) => status)).toEqual([201, 201]);
    expect(await assignments().countBy({ userId: person.id })).toBe(1);
    expect(await logs(person.id)).toHaveLength(1);
  });

  it('should find the account by email ignoring case, and refuse locked or missing ones', async () => {
    const roleId = await createRole([]);
    const person = await newPerson();
    const locked = await newPerson();
    const deleted = await newPerson();
    await users().update(locked.id, { lockedAt: new Date() });
    await users().update(deleted.id, { deletedAt: new Date() });
    const missing = { status: 404, code: 'AUTH_USER_NOT_FOUND' };

    const upperCase = { ...person, email: person.email.toUpperCase() };
    expect((await assign(admin, upperCase, roleId)).status).toBe(201);
    expect(await assign(admin, locked, roleId)).toMatchObject({
      status: 409,
      code: 'IAM_USER_LOCKED',
    });
    expect(await assign(admin, deleted, roleId)).toMatchObject(missing);
    expect(
      await assign(admin, { ...person, email: 'none@example.com' }, roleId),
    ).toMatchObject(missing);
    expect(await assign(admin, person, randomUUID())).toMatchObject({
      status: 404,
      code: 'IAM_ROLE_NOT_FOUND',
    });
    expect((await unassign(admin, person, randomUUID())).status).toBe(200);
  });

  it.each([
    [{ permissions: ['media.read', 'media.read'] }, 'permissions'],
    [{ permissions: ['media.fly'] }, 'permissions'],
    [{ permissions: undefined }, 'permissions'],
    [{ name: { en: '  ', vi: 'Vai' } }, 'name.en'],
    [{ name: { en: 'Role' } }, 'name.vi'],
    [{ name: { en: 'Role', vi: 'a'.repeat(61) } }, 'name.vi'],
    [{ name: undefined }, 'name'],
    [{ description: { en: 'a'.repeat(301) } }, 'description.en'],
  ])('should refuse %j and name the field (AC-241)', async (changes, field) => {
    const response = await test.app.inject({
      method: 'POST',
      url: ROLES,
      headers: { ...admin.headers, 'x-forwarded-for': randomAddress() },
      payload: { ...content([]), ...changes },
    });

    expect(response.statusCode).toBe(400);
    const { errors } = response.json<{ errors: { field: string }[] }>();
    expect(errors.map((error) => error.field)).toContain(field);
  });

  it('should list staff by email with search, role filter and all their roles', async () => {
    const roleId = await createRole([]);
    const otherRoleId = await createRole([]);
    const people = [await newPerson(), await newPerson(), await newPerson()];
    for (const person of people) await give(person, roleId);
    await give(people[0], otherRoleId);
    await users().update(people[1].id, {
      fullName: '100%_Real',
      lockedAt: new Date(),
    });
    const list = async (query: Record<string, string>) =>
      (await call(admin, 'GET', `${ASSIGNMENTS}?${new URLSearchParams(query)}`))
        .data as StaffListResponseDto;

    const all = await list({ roleId });
    const second = await list({ roleId, page: '2', limit: '2' });

    expect(all.items.map(({ email }) => email)).toEqual(
      people.map(({ email }) => email).sort(),
    );
    expect(
      all.items.find(({ userId }) => userId === people[0].id)?.roles,
    ).toHaveLength(2);
    expect(second.items).toEqual(all.items.slice(2));
    expect(second.meta.totalItems).toBe(3);
    expect((await list({ search: '%_real' })).items).toMatchObject([
      { userId: people[1].id, isLocked: true },
    ]);
    expect((await list({ search: people[2].email })).items).toHaveLength(1);
    expect((await list({ search: '%%' })).items).toEqual([]);
  });

  it('should stop at 50 roles', async () => {
    const missing = 50 - (await roles().count());
    await roles().insert(
      Array.from({ length: missing }, () => ({
        name: { en: randomUUID(), vi: randomUUID() },
      })),
    );

    expect(await call(admin, 'POST', ROLES, content([]))).toMatchObject({
      status: 409,
      code: 'IAM_ROLE_LIMIT_REACHED',
    });
  });
});
