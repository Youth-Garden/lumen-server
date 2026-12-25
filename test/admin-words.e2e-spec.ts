import { randomUUID } from 'crypto';
import { SystemRole } from '../src/contexts/iam/domain/enums/system-role.enum';
import { AuditLogEntity } from '../src/contexts/iam/infrastructure/entities/audit-log.entity';
import { RoleEntity } from '../src/contexts/iam/infrastructure/entities/role.entity';
import { UserRoleEntity } from '../src/contexts/iam/infrastructure/entities/user-role.entity';
import {
  MediaKind,
  MediaPreset,
} from '../src/contexts/media/domain/enums/media.enum';
import { MediaAssetEntity } from '../src/contexts/media/infrastructure/entities/media-asset.entity';
import type {
  AdminWordDetailResponseDto,
  AdminWordListResponseDto,
} from '../src/contexts/vocabulary/application/responses/admin-word.response.dto';
import { DefinitionEntity } from '../src/contexts/vocabulary/infrastructure/entities/definition.entity';
import { ExampleEntity } from '../src/contexts/vocabulary/infrastructure/entities/example.entity';
import { FlashcardEntity } from '../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import {
  SeedExclusionEntity,
  SeedExclusionKind,
} from '../src/contexts/vocabulary/infrastructure/entities/seed-exclusion.entity';
import { WordEntity } from '../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { AUDIT_LOG_WRITER } from '../src/shared/application/ports/audit-log.writer';
import type { IAuditLogWriter } from '../src/shared/application/ports/audit-log.writer';
import { TranslationStatus } from '../src/shared/constants/enums';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const WORDS = '/api/admin/vocabulary/words';
const source = { source: 'CMUdict', license: 'BSD' };
const meaning = (vi = 'quả táo') => ({
  partOfSpeech: 'noun',
  definition: { en: 'a fruit', vi },
  examples: [{ sentence: { en: 'Eat it.', vi: 'Ăn đi.' } }],
});

describe('Admin words (e2e)', () => {
  let test: TestApp;
  let editor: SignedInUser;

  beforeAll(async () => {
    test = await createTestApp();
    editor = await test.signIn(`${randomUUID()}@example.com`);
    const { id: roleId } = await test.dataSource
      .getRepository(RoleEntity)
      .findOneByOrFail({ code: SystemRole.CONTENT });
    await test.dataSource
      .getRepository(UserRoleEntity)
      .insert({ userId: editor.id, roleId });
  });

  beforeEach(() =>
    test.dataSource.query(
      'TRUNCATE vocab_words, vocab_folders, vocab_seed_exclusions, media_assets CASCADE',
    ),
  );

  afterEach(() => jest.restoreAllMocks());

  afterAll(() => test?.close());

  const repository = <T extends object>(entity: new () => T) =>
    test.dataSource.getRepository(entity);
  const call = async <T = unknown>(
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    payload?: object,
  ) => {
    const response = await test.app.inject({
      method,
      url: `${WORDS}${url}`,
      payload,
      headers: { ...editor.headers, 'x-forwarded-for': randomAddress() },
    });
    const body = response.json<{
      data: T;
      code: string;
      errors?: { field: string }[];
    }>();
    return {
      status: response.statusCode,
      data: body.data,
      code: body.code,
      field: body.errors?.[0]?.field,
    };
  };
  const create = async (term: string, changes: object = {}) => {
    const { status, data } = await call<{ id: string }>('POST', '', {
      term,
      definitions: [meaning()],
      ...changes,
    });
    expect(status).toBe(201);
    return data.id;
  };
  const get = async (id: string) =>
    (await call<AdminWordDetailResponseDto>('GET', `/${id}`)).data;
  const list = async (query = '') => {
    const { status, data } = await call<AdminWordListResponseDto>(
      'GET',
      `?${query}`,
    );
    expect(status).toBe(200);
    return data;
  };
  const listTerms = async (query: string) =>
    (await list(query)).items.map(({ term }) => term);
  const toBody = ({
    version,
    term,
    definitions,
  }: AdminWordDetailResponseDto) => ({
    version,
    term,
    definitions: definitions.map(
      ({ id, partOfSpeech, definition, synonyms, antonyms, examples }) => ({
        id,
        partOfSpeech,
        definition,
        synonyms,
        antonyms,
        examples: examples.map((item) => ({
          id: item.id,
          sentence: item.sentence,
        })),
      }),
    ),
  });
  const logsOf = (targetId: string) =>
    repository(AuditLogEntity).find({
      where: { targetId },
      order: { createdAt: 'ASC' },
    });
  /** Gives the content of a word the sources that seeded content has. */
  const addSources = async (wordId: string) => {
    await repository(WordEntity).update(wordId, {
      sources: {
        cefrLevel: { ...source, estimated: true },
        phoneticUs: source,
      },
    });
    const [definition] = await repository(DefinitionEntity).findBy({ wordId });
    const status = {
      source: 'Wiktionary',
      sourceRef: randomUUID(),
      translationStatus: TranslationStatus.AI_UNREVIEWED,
    };
    await repository(DefinitionEntity).update(definition.id, status);
    await repository(ExampleEntity).update(
      { definitionId: definition.id },
      status,
    );
  };
  const exclusions = async () =>
    (await repository(SeedExclusionEntity).find()).map(
      ({ kind, key }) => `${kind}:${key}`,
    );

  describe('list', () => {
    const addFolder = async (isSystem: boolean, ...wordIds: string[]) => {
      const { id: folderId } = await repository(FolderEntity).save({
        name: { en: 'Food', vi: 'Đồ ăn' },
        authorId: randomUUID(),
        isSystem,
      });
      await repository(FlashcardEntity).insert(
        wordIds.map((wordId) => ({ folderId, wordId })),
      );
      return folderId;
    };

    it('should join the values of a filter by "or" and filters by "and" (AC-275)', async () => {
      await create('one', { cefrLevel: 'A1' });
      await create('two', { cefrLevel: 'A2', phoneticUs: '/t/' });
      await create('three', { definitions: [meaning('số ba')] });
      await create('100%_sure', { cefrLevel: 'B1' });

      expect(await listTerms('level[]=A1&level[]=A2')).toEqual(['one', 'two']);
      expect(await listTerms('level[]=NONE')).toEqual(['three']);
      expect(await listTerms('level[]=A1&level[]=A2&search=TW')).toEqual([
        'two',
      ]);
      expect(await listTerms('search=số ba')).toEqual(['three']);
      expect(await listTerms('search=%25_')).toEqual(['100%_sure']);
      expect(await listTerms('search=nothing')).toEqual([]);
    });

    it('should call audio missing when either accent has none (AC-276)', async () => {
      const [us, both] = [await create('us'), await create('both')];
      await create('none');
      await repository(WordEntity).update(us, { audioUsUrl: '/us.mp3' });
      await repository(WordEntity).update(both, {
        audioUsUrl: '/us.mp3',
        audioUkUrl: '/uk.mp3',
        imageUrl: '/image.webp',
      });

      expect(await listTerms('missing[]=AUDIO')).toEqual(['none', 'us']);
      const { items } = await list('search=both');
      expect(items[0].missing).toEqual(['IPA', 'CEFR']);
    });

    it('should show the first meaning and the status that needs most attention', async () => {
      const id = await create('apple', {
        cefrLevel: 'A1',
        definitions: [meaning(), meaning('quả lê')],
      });
      await addSources(id);
      await create('bare');
      await repository(DefinitionEntity).delete({
        wordId: (await repository(WordEntity).findOneByOrFail({ term: 'bare' }))
          .id,
      });

      const { items, meta } = await list();

      expect(items).toEqual([
        {
          id,
          term: 'apple',
          phoneticUs: null,
          phoneticUk: null,
          cefrLevel: 'A1',
          isCefrEstimated: true,
          partOfSpeech: 'noun',
          meaning: { en: 'a fruit', vi: 'quả táo' },
          translationStatus: 'AI_UNREVIEWED',
          missing: ['IPA', 'AUDIO', 'IMAGE'],
          updatedAt: expect.any(String) as string,
          version: 1,
        },
        expect.objectContaining({
          term: 'bare',
          partOfSpeech: null,
          meaning: null,
          translationStatus: null,
          missing: ['IPA', 'AUDIO', 'IMAGE', 'DEFINITION', 'EXAMPLE', 'CEFR'],
        }),
      ]);
      expect(meta.totalItems).toBe(2);
      expect(await listTerms('status[]=AI_UNREVIEWED')).toEqual(['apple']);
      expect(await listTerms('status[]=HUMAN_REVIEWED')).toEqual([]);
      expect(await listTerms('missing[]=DEFINITION')).toEqual(['bare']);
    });

    it('should filter by system folder and never by a private one', async () => {
      const [apple, pear] = [await create('apple'), await create('pear')];
      const system = await addFolder(true, apple);
      const personal = await addFolder(false, pear);

      expect(await listTerms(`folderId=${system}`)).toEqual(['apple']);
      expect(await listTerms(`folderId=${personal}`)).toEqual([]);
      expect(
        await listTerms(`folderId=${system}&topicId=${randomUUID()}`),
      ).toEqual([]);
      expect((await get(apple)).folders).toEqual([
        {
          id: system,
          name: { en: 'Food', vi: 'Đồ ăn' },
          topicId: null,
          topicName: null,
        },
      ]);
      expect((await get(pear)).folders).toEqual([]);
    });

    it('should show each word once across pages of equal values (AC-264)', async () => {
      await repository(WordEntity).insert(
        Array.from({ length: 25 }, (_, index) => ({
          term: `word-${index}`,
          cefrLevel: index < 20 ? 'A1' : null,
        })),
      );

      for (const sort of ['cefrLevel', '-cefrLevel', '-updatedAt', '-term']) {
        const pages = await Promise.all(
          [1, 2, 3].map((page) => list(`sort=${sort}&limit=10&page=${page}`)),
        );
        const ids = pages.flatMap(({ items }) => items.map(({ id }) => id));
        expect([sort, new Set(ids).size, ids.length]).toEqual([sort, 25, 25]);
        expect(pages[0].meta).toMatchObject({ totalItems: 25, totalPages: 3 });
      }
      const last = await list('sort=-cefrLevel&limit=10&page=3');
      expect(last.items.map(({ cefrLevel }) => cefrLevel)).toEqual(
        Array(5).fill(null),
      );
    });

    it.each([
      'limit=101',
      'page=0',
      'sort=sources',
      'level[]=A7',
      'level=A1',
      'status[]=x',
      'missing[]=x',
      'folderId=1',
      `search=${'a'.repeat(101)}`,
    ])('should refuse %s (AC-269)', async (query) => {
      const { status, code } = await call('GET', `?${query}`);

      expect([status, code]).toEqual([400, 'VALIDATION_ERROR']);
    });
  });

  describe('create and edit', () => {
    it('should store a word with everything typed', async () => {
      await create('big');
      const image = '/media/large.webp';
      await repository(MediaAssetEntity).insert({
        kind: MediaKind.IMAGE,
        preset: MediaPreset.WORD_IMAGE,
        url: image,
        storageKey: 'large',
        fileName: 'large.png',
        mimeType: 'image/webp',
        bytes: 1,
        checksum: 'x',
      });

      const id = await create('  very   large ', {
        cefrLevel: 'B1',
        phoneticUs: '/l/',
        imageUrl: image,
        definitions: [
          { ...meaning(), synonyms: ['BIG'] },
          {
            ...meaning(),
            partOfSpeech: 'verb',
            pronunciation: {
              phoneticUs: '/x/',
              phoneticUk: null,
              audioUsUrl: null,
              audioUkUrl: null,
            },
          },
        ],
      });

      const word = await get(id);
      expect(word).toMatchObject({
        term: 'very large',
        version: 1,
        cefrLevel: 'B1',
        isCefrEstimated: false,
        phoneticUs: '/l/',
        phoneticUk: null,
        imageUrl: image,
        sources: null,
      });
      expect(word.definitions).toMatchObject([
        {
          partOfSpeech: 'noun',
          synonyms: ['big'],
          translationStatus: 'HUMAN_REVIEWED',
          pronunciation: null,
          examples: [{ sentence: { en: 'Eat it.', vi: 'Ăn đi.' } }],
        },
        { partOfSpeech: 'verb', pronunciation: { phoneticUs: '/x/' } },
      ]);
      const stored = await repository(WordEntity).findOneByOrFail({ id });
      expect([stored.createdBy, stored.updatedBy]).toEqual([
        editor.id,
        editor.id,
      ]);
    });

    it('should refuse a word that exists, also twice at once (AC-280)', async () => {
      await create('New Term');
      const body = (term: string) => ({ term, definitions: [meaning()] });

      const repeated = await call('POST', '', body(' new  term'));
      const together = await Promise.all(
        ['same', 'SAME', 'Same'].map((term) => call('POST', '', body(term))),
      );
      const other = await get(await create('other'));
      const renamed = await call('PUT', `/${other.id}`, {
        ...toBody(other),
        term: 'NEW TERM',
      });

      for (const { status, code } of [repeated, renamed]) {
        expect([status, code]).toEqual([409, 'VOCAB_WORD_ALREADY_EXISTS']);
      }
      expect(together.map(({ status }) => status).sort()).toEqual([
        201, 409, 409,
      ]);
      expect(await repository(WordEntity).count()).toBe(3);
    });

    it('should keep everything that was not edited (AC-277, AC-278, AC-279)', async () => {
      await create('big');
      const id = await create('large', {
        cefrLevel: 'A1',
        phoneticUs: '/l/',
        definitions: [{ ...meaning(), synonyms: ['big'] }, meaning('hai')],
      });
      await addSources(id);
      const before = await get(id);
      const rows = () =>
        test.dataSource.query<object[]>(
          'SELECT * FROM vocab_word_relations ORDER BY id',
        );
      const relations = await rows();

      const same = await call('PUT', `/${id}`, toBody(before));
      expect(same).toMatchObject({ status: 200, data: { version: 1 } });
      expect(await get(id)).toEqual(before);

      const body = toBody(before);
      body.definitions[1].definition = { en: 'a fruit', vi: 'nghĩa hai' };
      const edit = await call('PUT', `/${id}`, { ...body, phoneticUs: '/n/' });
      expect(edit).toMatchObject({ status: 200, data: { version: 2 } });

      const after = await get(id);
      expect(after.definitions[0]).toEqual(before.definitions[0]);
      expect(after.definitions[1]).toEqual({
        ...before.definitions[1],
        definition: { en: 'a fruit', vi: 'nghĩa hai' },
      });
      expect(after.sources).toEqual({ cefrLevel: before.sources?.cefrLevel });
      expect(await rows()).toEqual(relations);
      expect(await exclusions()).toEqual([]);
      const logs = await logsOf(id);
      expect(logs.map(({ action }) => action)).toEqual([
        'vocabulary.create',
        'vocabulary.update',
      ]);
      expect(logs[1].before).toMatchObject({ phoneticUs: '/l/' });
    });

    it('should save new places, additions and removals', async () => {
      const id = await create('large', {
        definitions: [meaning('một'), meaning('hai'), meaning('ba')],
      });
      const body = toBody(await get(id));
      const [first, second, third] = body.definitions;

      const { status } = await call('PUT', `/${id}`, {
        ...body,
        definitions: [third, meaning('bốn'), { ...first, examples: [] }],
      });

      expect(status).toBe(200);
      const { definitions } = await get(id);
      expect(
        definitions.map(({ definition, examples }) => [
          definition.vi,
          examples.length,
        ]),
      ).toEqual([
        ['ba', 1],
        ['bốn', 1],
        ['một', 0],
      ]);
      expect(definitions[0].id).toBe(third.id);
      expect(
        await repository(DefinitionEntity).existsBy({ id: second.id }),
      ).toBe(false);
      expect(await repository(ExampleEntity).count()).toBe(2);
    });

    it('should tell the seed what people removed or renamed (AC-192)', async () => {
      const id = await create('Large');
      await addSources(id);
      const body = toBody(await get(id));
      body.definitions[0].examples = [];

      await call('PUT', `/${id}`, body);
      expect(await exclusions()).toEqual(['CONTENT:large']);

      const renamed = { ...toBody(await get(id)), term: 'huge' };
      expect((await call('PUT', `/${id}`, renamed)).status).toBe(200);
      expect((await exclusions()).sort()).toEqual([
        'CONTENT:large',
        'WORD:large',
      ]);

      await create('LARGE');
      expect(await exclusions()).toEqual(['CONTENT:large']);
      expect(await repository(SeedExclusionEntity).count()).toBe(1);
      expect(SeedExclusionKind.CONTENT).toBe('CONTENT');
    });

    it('should let only one of two edits of the same version through (AC-273)', async () => {
      const id = await create('large');
      const body = toBody(await get(id));

      const answers = await Promise.all(
        ['A1', 'B1', 'C1'].map((cefrLevel) =>
          call('PUT', `/${id}`, { ...body, cefrLevel }),
        ),
      );

      const conflicts = answers.filter(({ status }) => status === 409);
      expect(conflicts.map(({ code }) => code)).toEqual([
        'ADMIN_VERSION_CONFLICT',
        'ADMIN_VERSION_CONFLICT',
      ]);
      expect((await get(id)).version).toBe(2);
      expect(await logsOf(id)).toHaveLength(2);
    });

    it('should leave the word as it was when saving fails (AC-285)', async () => {
      const id = await create('large');
      await addSources(id);
      const before = await get(id);
      jest
        .spyOn(
          test.app.get<IAuditLogWriter>(AUDIT_LOG_WRITER, { strict: false }),
          'write',
        )
        .mockRejectedValueOnce(new Error('log is down'));

      const { status } = await call('PUT', `/${id}`, {
        ...toBody(before),
        term: 'huge',
        definitions: [meaning('khác')],
      });

      expect(status).toBe(500);
      expect(await get(id)).toEqual(before);
      expect(await exclusions()).toEqual([]);
    });

    it('should refuse a definition of another word and change nothing (AC-281)', async () => {
      const [mine, other] = [
        await get(await create('mine')),
        await get(await create('other')),
      ];

      const answer = await call('PUT', `/${mine.id}`, {
        ...toBody(mine),
        cefrLevel: 'C2',
        definitions: toBody(other).definitions,
      });

      expect(answer).toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
        field: 'definitions.0.id',
      });
      expect(await get(mine.id)).toEqual(mine);
      expect(await get(other.id)).toEqual(other);
    });

    it('should refuse a file from outside the media library', async () => {
      const id = await create('large');
      await repository(WordEntity).update(id, { imageUrl: '/seed.webp' });
      const body = toBody(await get(id));
      const outside = 'https://example.com/x.png';

      for (const change of [{ imageUrl: outside }, { audioUkUrl: outside }]) {
        const { status, code } = await call('PUT', `/${id}`, {
          ...body,
          ...change,
        });
        expect([status, code]).toEqual([400, 'MEDIA_NOT_ALLOWED']);
      }
      const current = { ...body, imageUrl: '/seed.webp' };
      expect((await call('PUT', `/${id}`, current)).status).toBe(200);
    });

    it.each<[string, object]>([
      ['term', { term: ' ' }],
      ['term', { term: 'a'.repeat(101) }],
      ['cefrLevel', { cefrLevel: 'A7' }],
      ['phoneticUs', { phoneticUs: 'a'.repeat(101) }],
      ['definitions', { definitions: [] }],
      ['definitions', { definitions: Array(21).fill(meaning()) }],
      [
        'definitions.0.partOfSpeech',
        { definitions: [{ ...meaning(), partOfSpeech: 'thing' }] },
      ],
      [
        'definitions.0.definition.en',
        { definitions: [{ ...meaning(), definition: { en: ' ', vi: 'x' } }] },
      ],
      ['definitions.0.definition.vi', { definitions: [meaning(' ')] }],
      [
        'definitions.0.definition.vi',
        { definitions: [meaning('a'.repeat(1001))] },
      ],
      ['definitions.0.definition', { definitions: [{ partOfSpeech: 'noun' }] }],
      [
        'definitions.0.synonyms',
        { definitions: [{ ...meaning(), synonyms: ['a', 'A'] }] },
      ],
      [
        'definitions.0.synonyms.0',
        { definitions: [{ ...meaning(), synonyms: ['unknown'] }] },
      ],
      [
        'definitions.0.examples',
        {
          definitions: [
            { ...meaning(), examples: Array(11).fill(meaning().examples[0]) },
          ],
        },
      ],
    ])('should refuse a bad %s', async (field, change) => {
      const answer = await call('POST', '', {
        term: 'large',
        definitions: [meaning()],
        ...change,
      });

      expect(answer).toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
        field,
      });
      expect(await repository(WordEntity).count()).toBe(0);
    });

    it('should answer 404 for a word that does not exist', async () => {
      const body = { version: 1, term: 'x', definitions: [meaning()] };
      for (const answer of [
        await call('GET', `/${randomUUID()}`),
        await call('PUT', `/${randomUUID()}`, body),
      ]) {
        expect(answer).toMatchObject({
          status: 404,
          code: 'VOCAB_WORD_NOT_FOUND',
        });
      }
    });
  });

  describe('bulk level', () => {
    const setLevel = (selection: unknown, cefrLevel: unknown = 'B2') =>
      call<{ changed: number; unchanged: number }>('POST', '/bulk-level', {
        selection,
        cefrLevel,
      });
    const levels = async () =>
      (await repository(WordEntity).find({ order: { term: 'ASC' } })).map(
        ({ cefrLevel }) => cefrLevel,
      );

    it('should change the chosen words with one batch in the log (AC-272)', async () => {
      const a = await create('a', { cefrLevel: 'A1' });
      const b = await create('b', { cefrLevel: 'B2' });
      const c = await create('c');
      await addSources(a);
      await create('d');

      const { status, data } = await setLevel({ ids: [a, b, c] });

      expect([status, data]).toEqual([201, { changed: 2, unchanged: 1 }]);
      expect(await levels()).toEqual(['B2', 'B2', 'B2', null]);
      const word = await get(a);
      expect(word).toMatchObject({ version: 2, isCefrEstimated: false });
      expect(word.sources).toEqual({ phoneticUs: source });
      expect((await get(b)).version).toBe(1);
      const entries = await Promise.all([a, b, c].map(logsOf));
      expect(entries.map(({ length }) => length)).toEqual([2, 1, 2]);
      const [first, , third] = entries.map((logs) => logs[1]);
      expect(first).toMatchObject({
        before: { cefrLevel: 'A1' },
        after: { cefrLevel: 'B2' },
        batchId: expect.any(String) as string,
      });
      expect(third.batchId).toBe(first.batchId);
    });

    it('should change every match of a filter, or none when it changed (AC-271)', async () => {
      await create('a', { cefrLevel: 'A1' });
      await create('b', { cefrLevel: 'A1' });
      await create('c', { cefrLevel: 'C1' });
      const filter = { level: ['A1'], status: ['HUMAN_REVIEWED'] };

      const outdated = await setLevel({ filter, expectedTotal: 3 });
      expect(outdated).toMatchObject({
        status: 409,
        code: 'ADMIN_SELECTION_CHANGED',
      });
      expect(await levels()).toEqual(['A1', 'A1', 'C1']);

      const { data } = await setLevel({ filter, expectedTotal: 2 }, null);
      expect(data).toEqual({ changed: 2, unchanged: 0 });
      expect(await levels()).toEqual([null, null, 'C1']);
    });

    it('should change none when one word is gone (AC-270)', async () => {
      const id = await create('a', { cefrLevel: 'A1' });

      const { status, code } = await setLevel({ ids: [id, randomUUID()] });

      expect([status, code]).toEqual([409, 'ADMIN_SELECTION_CHANGED']);
      expect(await levels()).toEqual(['A1']);
      expect(await logsOf(id)).toHaveLength(1);
    });

    it('should take 6,000 words at once and no more', async () => {
      const add = (from: number, to: number) =>
        test.dataSource.query(
          `INSERT INTO vocab_words (term) SELECT 'w' || n FROM generate_series($1::int, $2::int) n`,
          [from, to],
        );
      await add(1, 6000);

      const { data } = await setLevel({ filter: {}, expectedTotal: 6000 });
      expect(data).toEqual({ changed: 6000, unchanged: 0 });

      await add(6001, 6001);
      const { status, code } = await setLevel({
        filter: {},
        expectedTotal: 6001,
      });
      expect([status, code]).toEqual([409, 'ADMIN_SELECTION_TOO_LARGE']);
    });

    it('should refuse a bad selection (AC-274)', async () => {
      const id = await create('a');
      const many = Array.from({ length: 501 }, () => randomUUID());

      for (const selection of [
        undefined,
        {},
        { ids: [] },
        { ids: [id, id.toUpperCase()] },
        { ids: many },
        { ids: ['1'] },
        { filter: {} },
        { filter: { level: ['A7'] }, expectedTotal: 1 },
        { ids: [id], filter: {}, expectedTotal: 1 },
      ]) {
        const { status, code } = await setLevel(selection);
        expect([selection, status, code]).toEqual([
          selection,
          400,
          'VALIDATION_ERROR',
        ]);
      }
      expect((await setLevel({ ids: [id] }, 'A7')).status).toBe(400);
      expect(await levels()).toEqual([null]);
    });
  });
});
