import { randomUUID } from 'crypto';
import { SystemRole } from '../src/contexts/iam/domain/enums/system-role.enum';
import { AuditLogEntity } from '../src/contexts/iam/infrastructure/entities/audit-log.entity';
import { RoleEntity } from '../src/contexts/iam/infrastructure/entities/role.entity';
import { UserRoleEntity } from '../src/contexts/iam/infrastructure/entities/user-role.entity';
import type { AdminWordDetailResponseDto } from '../src/contexts/vocabulary/application/responses/admin-word.response.dto';
import { WordEntity } from '../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { AuditLogListResponseDto } from '../src/contexts/iam/application/responses/audit-log.response.dto';
import { AUDIT_LOG_WRITER } from '../src/shared/application/ports/audit-log.writer';
import type { IAuditLogWriter } from '../src/shared/application/ports/audit-log.writer';
import { AuditActorType } from '../src/shared/constants/enums';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const ADMIN_WORDS = '/api/admin/vocabulary/words';
const definition = {
  partOfSpeech: 'noun',
  definition: { en: 'a fruit', vi: 'quả' },
  examples: [{ sentence: { en: 'Eat it.', vi: 'Ăn đi.' } }],
};
const LOGS = '/api/admin/audit-logs';

describe('Audit log (e2e)', () => {
  let test: TestApp;
  let admin: SignedInUser;

  beforeAll(async () => {
    test = await createTestApp();
    admin = await test.signIn(`${randomUUID()}@example.com`);
    const role = await test.dataSource
      .getRepository(RoleEntity)
      .findOneByOrFail({ code: SystemRole.ADMIN });
    await test.dataSource
      .getRepository(UserRoleEntity)
      .insert({ userId: admin.id, roleId: role.id });
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(() => test?.close());

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
  ) =>
    test.app.inject({
      method,
      url,
      payload,
      headers: { ...admin.headers, 'x-forwarded-for': randomAddress() },
    });
  const list = async (query: Record<string, string>) => {
    const response = await call('GET', `${LOGS}?${new URLSearchParams(query)}`);
    expect(response.statusCode).toBe(200);
    return response.json<{ data: AuditLogListResponseDto }>().data;
  };
  const createWord = async () => {
    const term = `word-${randomUUID()}`;
    const response = await call('POST', ADMIN_WORDS, {
      term,
      cefrLevel: 'A1',
      definitions: [definition],
    });
    expect(response.statusCode).toBe(201);
    return { id: response.json<{ data: { id: string } }>().data.id, term };
  };
  const editWord = async (id: string, change: object) => {
    const { json } = await call('GET', `${ADMIN_WORDS}/${id}`);
    const { data } = json<{ data: AdminWordDetailResponseDto }>();
    return call('PUT', `${ADMIN_WORDS}/${id}`, {
      version: data.version,
      term: data.term,
      definitions: [
        { ...definition, id: data.definitions[0].id, examples: undefined },
      ],
      ...change,
    });
  };
  const words = () => test.dataSource.getRepository(WordEntity);
  const failNextEntry = () =>
    jest
      .spyOn(
        test.app.get<IAuditLogWriter>(AUDIT_LOG_WRITER, { strict: false }),
        'write',
      )
      .mockRejectedValueOnce(new Error('log is down'));

  it('should record who changed a word and only what changed (AC-224, AC-226, AC-227)', async () => {
    const { id, term } = await createWord();
    const edit = { cefrLevel: 'B1' };
    expect((await editWord(id, edit)).statusCode).toBe(200);
    expect((await editWord(id, edit)).statusCode).toBe(200);
    expect(
      (
        await call('POST', `${ADMIN_WORDS}/bulk-delete`, {
          ids: [id],
          expectedLearners: 0,
        })
      ).statusCode,
    ).toBe(201);

    const { items } = await list({ targetId: id });

    const content = {
      term,
      definitions: [
        {
          partOfSpeech: 'noun',
          definition: { en: 'a fruit', vi: 'quả' },
          examples: [{ en: 'Eat it.', vi: 'Ăn đi.' }],
        },
      ],
    };
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      action: 'vocabulary.delete',
      before: { ...content, cefrLevel: 'B1' },
      after: null,
    });
    expect(items[1]).toEqual({
      id: expect.any(String) as string,
      createdAt: expect.any(String) as string,
      actor: { type: 'USER', id: admin.id, fullName: null },
      action: 'vocabulary.update',
      targetType: 'WORD',
      targetId: id,
      targetLabel: term,
      before: { cefrLevel: 'A1' },
      after: { cefrLevel: 'B1' },
      batchId: null,
    });
    expect(items[2]).toMatchObject({
      action: 'vocabulary.create',
      before: null,
      after: { ...content, cefrLevel: 'A1' },
    });
  });

  it('should undo the change when its entry cannot be written (AC-225)', async () => {
    const { id } = await createWord();

    failNextEntry();
    const edit = await editWord(id, { cefrLevel: 'C2' });
    failNextEntry();
    const removal = await call('POST', `${ADMIN_WORDS}/bulk-delete`, {
      ids: [id],
      expectedLearners: 0,
    });

    expect([edit.statusCode, removal.statusCode]).toEqual([500, 500]);
    const word = await words().findOneByOrFail({ id });
    expect(word.cefrLevel).toBe('A1');
    expect((await list({ targetId: id })).items).toHaveLength(1);
  });

  it('should write no entry when the change is refused (AC-225)', async () => {
    const [first, second] = [await createWord(), await createWord()];

    const response = await editWord(second.id, {
      term: first.term,
    });

    expect(response.json()).toMatchObject({
      code: 'VOCAB_WORD_ALREADY_EXISTS',
    });
    expect((await list({ targetId: second.id })).items).toHaveLength(1);
  });

  it('should hold nothing personal after a person used every account feature (AC-228)', async () => {
    const email = `marked.${randomUUID()}@example.com`;
    const person = await test.signIn(email);
    const headers = {
      ...person.headers,
      'x-forwarded-for': randomAddress(),
    };
    await test.app.inject({
      method: 'PUT',
      url: '/api/iam/profile',
      headers,
      payload: { fullName: 'Marked Name', phone: '+84901234567' },
    });
    await test.app.inject({
      method: 'POST',
      url: '/api/iam/refresh',
      headers,
      payload: { refreshToken: person.refreshToken },
    });

    const rows = JSON.stringify(
      await test.dataSource.getRepository(AuditLogEntity).find(),
    );

    expect(rows).not.toMatch(/marked|84901234567|example\.com/i);
    expect(rows).not.toContain(person.refreshToken);
  });

  describe('filters and pages (AC-243)', () => {
    const targetId = randomUUID();
    const batchId = randomUUID();
    const otherActor = randomUUID();
    const noon = new Date('2026-03-10T05:00:00.000Z');
    const minutesAfterNoon = (minutes: number) =>
      new Date(noon.getTime() + minutes * 60_000);

    beforeAll(async () => {
      const row = (
        createdAt: Date,
        changes: { actorId?: string; action?: string; batchId?: string } = {},
      ) => ({
        createdAt,
        actorType: AuditActorType.USER,
        actorId: admin.id,
        action: 'word.test',
        targetType: 'WORD',
        targetId,
        ...changes,
      });
      await test.dataSource
        .getRepository(AuditLogEntity)
        .insert([
          ...Array.from({ length: 7 }, () => row(noon)),
          row(minutesAfterNoon(1), { actorId: otherActor }),
          row(minutesAfterNoon(2), { batchId, action: 'word.other' }),
        ]);
    });

    it('should neither repeat nor skip entries of the same time', async () => {
      const pages = await Promise.all(
        ['1', '2', '3'].map((page) => list({ targetId, page, limit: '3' })),
      );

      const ids = pages.flatMap(({ items }) => items.map(({ id }) => id));
      expect(new Set(ids).size).toBe(9);
      expect(pages[0].meta.totalItems).toBe(9);
      expect(pages[0].items[0].batchId).toBe(batchId);
    });

    it.each([
      [{ actorId: otherActor }, 1],
      [{ batchId }, 1],
      [{ action: 'word.test' }, 8],
      [{ targetType: 'ROLE' }, 0],
      [{ from: minutesAfterNoon(1).toISOString() }, 2],
      [{ to: minutesAfterNoon(1).toISOString() }, 7],
      [
        {
          from: noon.toISOString(),
          to: minutesAfterNoon(2).toISOString(),
          action: 'word.test',
        },
        8,
      ],
    ])('should count the entries matching %j', async (filter, total) => {
      const { meta } = await list({ targetId, ...filter });

      expect(meta.totalItems).toBe(total);
    });

    it('should show no name for an account that is gone', async () => {
      const { items } = await list({ targetId, actorId: otherActor });

      expect(items[0].actor).toEqual({
        type: 'USER',
        id: otherActor,
        fullName: null,
      });
    });

    it.each([
      'actorId=1',
      'limit=101',
      'from=yesterday',
      'from=2026-03-11T00:00:00Z&to=2026-03-11T00:00:00Z',
    ])('should refuse %s', async (query) => {
      expect((await call('GET', `${LOGS}?${query}`)).statusCode).toBe(400);
    });
  });
});
