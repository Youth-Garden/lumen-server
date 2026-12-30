import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { TranslationStatus } from '../../src/shared/constants/enums';
import { SeedExclusionKind } from '../../src/contexts/vocabulary/infrastructure/entities/seed-exclusion.entity';
import { PartOfSpeech } from '../../src/contexts/vocabulary/domain/types/part-of-speech';
import {
  type DatasetSense,
  type DatasetWord,
  WordListId,
} from '../../src/seed/dataset/dataset.types';
import { buildFolders } from '../../src/seed/dataset/folders';
import type { SeedDataset } from '../../src/seed/content/vocabulary/load-dataset';
import { seedVocabulary } from '../../src/seed/content/vocabulary/seed-vocabulary';
import { folderSeedId } from '../../src/seed/content/vocabulary/stable-id';
import { createSeedDataSource } from '../../src/seed/support/seed-data-source';
import { createTestDatabase, TestDatabase } from './support/test-database';

const SOURCE = { source: 'Test dictionary', license: 'MIT' };
const ADMIN = randomUUID();
const LEARNER = randomUUID();
const FOLDER = folderSeedId(WordListId.NGSL);
const LEARNER_TABLES = [
  'vocab_user_progress',
  'vocab_memory_states',
  'vocab_review_logs',
  'vocab_study_settings',
  'vocab_memory_conversions',
];
const CONTENT_TABLES = [
  'vocab_words',
  'vocab_definitions',
  'vocab_examples',
  'vocab_word_relations',
  'vocab_folders',
  'vocab_topics',
  'vocab_flashcards',
  'vocab_seed_versions',
  'vocab_seed_exclusions',
];

function createSense(
  ref: string,
  meaning: string,
  overrides: Partial<DatasetSense> = {},
): DatasetSense {
  return {
    ref,
    partOfSpeech: PartOfSpeech.NOUN,
    pronunciation: null,
    definition: { en: `definition of ${ref}`, vi: meaning },
    source: 'WordNet',
    translationSource: 'AI',
    translationStatus: TranslationStatus.AI_UNREVIEWED,
    synonyms: [],
    antonyms: [],
    examples: [
      {
        ref: `${ref}-1`,
        sentence: { en: `Sentence for ${ref}`, vi: 'Câu ví dụ' },
        source: 'Tatoeba',
        attribution: { author: 'ann', license: 'CC BY 2.0 FR' },
        translationStatus: TranslationStatus.AI_UNREVIEWED,
      },
    ],
    ...overrides,
  };
}

function createWord(
  term: string,
  senses: DatasetSense[],
  overrides: Partial<DatasetWord> = {},
): DatasetWord {
  return {
    term,
    frequencyRank: 1,
    cefrLevel: 'A1',
    phoneticUs: `/${term}/`,
    phoneticUk: null,
    imageUrl: null,
    sources: { cefrLevel: SOURCE, phoneticUs: SOURCE },
    topicId: 'common',
    lists: { [WordListId.NGSL]: 1 },
    senses,
    ...overrides,
  };
}

const record = createWord('record', [
  createSense('record-1', 'ghi lại', { synonyms: ['café'] }),
  createSense('record-2', 'hồ sơ', {
    pronunciation: {
      phoneticUs: '/ˈrekɚd/',
      phoneticUk: null,
      sources: { phoneticUs: SOURCE },
    },
  }),
]);
const cafe = createWord('café', [createSense('cafe-1', 'quán cà phê')]);

function createDataset(...words: DatasetWord[]): SeedDataset {
  return {
    version: '1.0.0',
    checksum: JSON.stringify(words).length.toString(),
    words,
    folders: buildFolders(words).filter(({ topics }) => topics.length > 0),
  };
}

describe('Vocabulary seed on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;

  const load = (
    dataset = createDataset(record, cafe),
    { dryRun = false } = {},
  ) =>
    dataSource.transaction((manager) =>
      seedVocabulary(manager, { dryRun }, dataset),
    );
  const query = <T>(sql: string, parameters?: unknown[]) =>
    dataSource.query<T[]>(sql, parameters);
  const snapshot = async (tables: string[]) => {
    const rows: Record<string, unknown> = {};
    for (const table of tables) {
      rows[table] = await query(
        `SELECT to_jsonb(item) AS row FROM ${table} AS item ORDER BY 1`,
      );
    }
    return rows;
  };
  const insert = async (table: string, row: Record<string, unknown>) => {
    const id = randomUUID();
    const values = { id, ...row };
    const columns = Object.keys(values).map((name) => `"${name}"`);
    await query(
      `INSERT INTO ${table} (${columns.join(', ')})
       VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
      Object.values(values),
    );
    return id;
  };
  const exclude = (kind: SeedExclusionKind, key: string) =>
    query('INSERT INTO vocab_seed_exclusions (kind, key) VALUES ($1, $2)', [
      kind,
      key,
    ]);
  const findWord = async (term: string) => {
    const [word] = await query<{
      id: string;
      version: number;
      cefrLevel: string | null;
      phoneticUs: string | null;
      sources: Record<string, unknown> | null;
    }>('SELECT * FROM vocab_words WHERE term = $1', [term]);
    return word;
  };
  const findDefinition = async (ref: string) => {
    const [definition] = await query<{
      id: string;
      wordId: string;
      definition: { en: string; vi: string };
      translationStatus: string;
      reviewReason: string | null;
      pronunciation: { phoneticUs: string | null } | null;
    }>('SELECT * FROM vocab_definitions WHERE "sourceRef" = $1', [ref]);
    return definition;
  };

  beforeAll(async () => {
    jest.spyOn(console, 'log').mockImplementation();
    database = await createTestDatabase();
    const url = new URL(database.url);
    dataSource = await createSeedDataSource({
      url: database.url,
      host: url.hostname,
      port: url.port,
      database: url.pathname.slice(1),
    }).initialize();
    await dataSource.query(
      'INSERT INTO iam_users (id, email) VALUES ($1, $2), ($3, $4)',
      [ADMIN, `${ADMIN}@example.com`, LEARNER, `${LEARNER}@example.com`],
    );
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  beforeEach(() =>
    query(
      `TRUNCATE ${[...CONTENT_TABLES, ...LEARNER_TABLES].join(', ')} CASCADE`,
    ),
  );

  it('should change nothing when the same data is loaded twice', async () => {
    await load();
    const wordId = (await findWord('record')).id;
    const privateFolder = await insert('vocab_folders', {
      name: { en: 'Mine' },
      authorId: LEARNER,
    });
    await insert('vocab_flashcards', { folderId: privateFolder, wordId });
    const [card] = await query<{ id: string }>(
      'SELECT id FROM vocab_flashcards WHERE "folderId" = $1',
      [FOLDER],
    );
    await insert('vocab_user_progress', {
      userId: LEARNER,
      flashcardId: card.id,
    });
    const before = await snapshot([...CONTENT_TABLES, ...LEARNER_TABLES]);

    await load();

    expect(await snapshot([...CONTENT_TABLES, ...LEARNER_TABLES])).toEqual(
      before,
    );
  });

  it('should link relations to the word they name', async () => {
    await load();

    const relations = await query(
      'SELECT "targetTerm", "targetWordId" FROM vocab_word_relations',
    );
    expect(relations).toEqual([
      { targetTerm: 'café', targetWordId: (await findWord('café')).id },
    ]);
  });

  it('should write nothing when it is a dry run', async () => {
    await load(undefined, { dryRun: true });

    expect(await query('SELECT id FROM vocab_words')).toEqual([]);
  });

  it('should restore the previous state when it fails partway', async () => {
    await load();
    const before = await snapshot(CONTENT_TABLES);
    const failing = dataSource.transaction(async (manager: EntityManager) => {
      await seedVocabulary(
        manager,
        { dryRun: false },
        createDataset(createWord('new', [createSense('new-1', 'mới')])),
      );
      throw new Error('stopped');
    });

    await expect(failing).rejects.toThrow('stopped');
    expect(await snapshot(CONTENT_TABLES)).toEqual(before);
  });

  it('should take over an old set and keep its cards and word ids', async () => {
    const folderId = await insert('vocab_folders', {
      name: { en: 'General English' },
      authorId: ADMIN,
      isSystem: true,
    });
    const wordId = await insert('vocab_words', {
      term: 'CafÃ©',
      phoneticUs: '/wrong/',
      audioUsUrl: 'https://old.example/audio.mp3',
    });
    const gone = await insert('vocab_words', { term: 'gone' });
    await insert('vocab_definitions', {
      wordId,
      partOfSpeech: 'noun',
      definition: { en: 'old', vi: 'cũ' },
    });
    const cards = [
      await insert('vocab_flashcards', { folderId, wordId }),
      await insert('vocab_flashcards', { folderId, wordId: gone }),
    ];

    await load();

    expect(await findWord('café')).toMatchObject({
      id: wordId,
      phoneticUs: '/café/',
      audioUsUrl: null,
    });
    expect(
      await query(
        'SELECT "sourceRef" FROM vocab_definitions WHERE "wordId" = $1',
        [wordId],
      ),
    ).toEqual([{ sourceRef: 'cafe-1' }]);
    expect(
      await query(
        'SELECT id FROM vocab_flashcards WHERE "folderId" = $1 AND id = ANY($2)',
        [FOLDER, cards],
      ),
    ).toHaveLength(2);
    expect(await query('SELECT id FROM vocab_folders')).toEqual([
      { id: FOLDER },
    ]);
  });

  it('should keep a card when its word left the data set', async () => {
    await load();
    const { id } = await findWord('café');

    await load(createDataset(createWord('record', [record.senses[0]])));

    expect((await findWord('café')).id).toBe(id);
    expect(await query('SELECT id FROM vocab_flashcards')).toHaveLength(2);
    expect(await findDefinition('record-2')).toBeUndefined();
  });

  describe('after an admin edit', () => {
    const newer = createDataset(
      createWord(
        'record',
        [
          createSense('record-1', 'nghĩa mới'),
          createSense('record-2', 'nghĩa mới 2', {
            pronunciation: {
              phoneticUs: '/new/',
              phoneticUk: null,
              sources: { phoneticUs: SOURCE },
            },
          }),
        ],
        { cefrLevel: 'B2', phoneticUs: '/new/' },
      ),
      cafe,
    );

    beforeEach(() => load());

    it('should update a field only when it still has its source', async () => {
      await query(
        `UPDATE vocab_words SET "cefrLevel" = 'C1', sources = sources - 'cefrLevel' WHERE term = 'record'`,
      );

      await load(newer);

      const word = await findWord('record');
      expect(word).toMatchObject({ cefrLevel: 'C1', phoneticUs: '/new/' });
      expect(word.sources).not.toHaveProperty('cefrLevel');
    });

    it('should leave a definition alone when a person reviewed it', async () => {
      await query(
        `UPDATE vocab_definitions SET "translationStatus" = 'HUMAN_REVIEWED' WHERE "sourceRef" = 'record-1'`,
      );

      await load(newer);

      expect((await findDefinition('record-1')).definition.vi).toBe('ghi lại');
      expect((await findDefinition('record-2')).definition.vi).toBe(
        'nghĩa mới 2',
      );
    });

    it('should send a rejected translation back to review only when the text is new', async () => {
      const reject = `"translationStatus" = 'AI_REJECTED', "reviewReason" = 'WRONG_MEANING'`;
      await query(`UPDATE vocab_definitions SET ${reject}`);
      await query(`UPDATE vocab_examples SET ${reject}`);

      await load(newer);

      expect(await findDefinition('record-1')).toMatchObject({
        definition: { vi: 'nghĩa mới' },
        translationStatus: TranslationStatus.AI_UNREVIEWED,
        reviewReason: null,
      });
      expect(await findDefinition('cafe-1')).toMatchObject({
        translationStatus: TranslationStatus.AI_REJECTED,
        reviewReason: 'WRONG_MEANING',
      });
      expect(
        await query(
          'SELECT DISTINCT "translationStatus" AS status FROM vocab_examples',
        ),
      ).toEqual([{ status: TranslationStatus.AI_REJECTED }]);
    });

    it('should raise the version only of the words it changes', async () => {
      await load(newer);

      expect((await findWord('record')).version).toBe(2);
      expect((await findWord('café')).version).toBe(1);
    });

    it('should not bring back a deleted word when it is excluded', async () => {
      await query(`DELETE FROM vocab_words WHERE term = 'record'`);
      await exclude(SeedExclusionKind.WORD, 'record');

      await load(newer);

      expect(await findWord('record')).toBeUndefined();
      expect(await query('SELECT id FROM vocab_flashcards')).toHaveLength(1);
    });

    it('should not bring back a deleted card when it is excluded', async () => {
      await query('DELETE FROM vocab_flashcards WHERE "wordId" = $1', [
        (await findWord('café')).id,
      ]);
      await exclude(SeedExclusionKind.CARD, `${FOLDER}:café`);

      await load(newer);

      expect(await query('SELECT id FROM vocab_flashcards')).toHaveLength(1);
    });

    it('should keep the cards of a deleted topic without a topic', async () => {
      const [topic] = await query<{ id: string }>(
        'SELECT id FROM vocab_topics',
      );
      await query('DELETE FROM vocab_topics');
      await exclude(SeedExclusionKind.TOPIC, topic.id);

      await load(newer);

      expect(await query('SELECT id FROM vocab_topics')).toEqual([]);
      expect(await query('SELECT "topicId" FROM vocab_flashcards')).toEqual([
        { topicId: null },
        { topicId: null },
      ]);
    });

    it('should not bring back a deleted folder when it is excluded', async () => {
      await query('DELETE FROM vocab_folders');
      await exclude(SeedExclusionKind.FOLDER, FOLDER);

      await load(newer);

      expect(await query('SELECT id FROM vocab_folders')).toEqual([]);
      expect(await findWord('record')).toBeDefined();
    });

    it('should add no content when an admin deleted some of the word', async () => {
      await query(
        `DELETE FROM vocab_definitions WHERE "sourceRef" = 'record-2'`,
      );
      await query('DELETE FROM vocab_examples');
      await exclude(SeedExclusionKind.CONTENT, 'record');

      await load(newer);

      expect(await findDefinition('record-2')).toBeUndefined();
      const { id, definition } = await findDefinition('record-1');
      expect(definition.vi).toBe('nghĩa mới');
      expect(
        await query('SELECT id FROM vocab_examples WHERE "definitionId" = $1', [
          id,
        ]),
      ).toEqual([]);
    });

    it('should not bring back a pronunciation when it was removed', async () => {
      await query('UPDATE vocab_definitions SET pronunciation = NULL');

      await load(newer);

      expect((await findDefinition('record-2')).pronunciation).toBeNull();
    });

    it('should keep a pronunciation when it was changed by hand', async () => {
      await query(
        `UPDATE vocab_definitions SET pronunciation = '{"phoneticUs":"/mine/","phoneticUk":null,"audioUsUrl":null,"audioUkUrl":null,"sources":{}}' WHERE "sourceRef" = 'record-2'`,
      );

      await load(newer);

      expect((await findDefinition('record-2')).pronunciation).toMatchObject({
        phoneticUs: '/mine/',
      });
    });

    it('should leave a word alone when an admin created it', async () => {
      await query('UPDATE vocab_words SET created_by = $1', [ADMIN]);
      const tables = ['vocab_words', 'vocab_definitions', 'vocab_examples'];
      const before = await snapshot(tables);

      await load(newer);

      expect(await snapshot(tables)).toEqual(before);
    });

    it('should leave a folder and a topic alone when they were edited', async () => {
      for (const table of ['vocab_folders', 'vocab_topics']) {
        await query(
          `UPDATE ${table} SET name = '{"en":"Edited"}', updated_by = $1`,
          [ADMIN],
        );
      }

      await load(newer);

      for (const table of ['vocab_folders', 'vocab_topics']) {
        expect(await query(`SELECT name FROM ${table}`)).toEqual([
          { name: { en: 'Edited' } },
        ]);
      }
    });
  });
});
