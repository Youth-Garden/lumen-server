import { DataSource } from 'typeorm';
import { AuditLogWriter } from '../../src/contexts/iam/infrastructure/audit/audit-log.writer';
import { WORD_SORT_FIELDS } from '../../src/contexts/vocabulary/domain/repositories/vocabulary-word.repository.interface';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { VocabularyWordRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/vocabulary-word.repository';
import { createTestDatabase, TestDatabase } from './support/test-database';

describe('Word list on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;
  let words: VocabularyWordRepository;

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
      entities: ['src/contexts/*/infrastructure/entities/*.entity.ts'],
    }).initialize();
    words = new VocabularyWordRepository(
      dataSource.getRepository(WordEntity),
      dataSource,
      new AuditLogWriter(),
    );
    await dataSource.getRepository(WordEntity).save(
      Array.from({ length: 25 }, (_, index) => ({
        term: `word${index}`,
        cefrLevel: index % 2 === 0 ? 'A1' : 'B1',
      })),
    );
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  it.each(WORD_SORT_FIELDS)(
    'should return every word once across pages when sorted by %s',
    async (sortBy) => {
      const pages = await Promise.all(
        [1, 2, 3].map((page) =>
          words.findAll({ sortBy, sortOrder: 'ASC', page, limit: 10 }),
        ),
      );

      const terms = pages.flatMap(({ items }) => items.map(({ term }) => term));
      expect(terms).toHaveLength(25);
      expect(new Set(terms).size).toBe(25);
    },
  );

  it('should sort by term in both directions', async () => {
    const list = async (sortOrder: 'ASC' | 'DESC') => {
      const { items } = await words.findAll({
        sortBy: 'term',
        sortOrder,
        page: 1,
        limit: 25,
      });
      return items.map(({ term }) => term);
    };

    expect(await list('DESC')).toEqual((await list('ASC')).reverse());
  });
});
