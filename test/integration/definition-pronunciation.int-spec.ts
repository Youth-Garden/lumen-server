import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { AuditLogWriter } from '../../src/contexts/iam/infrastructure/audit/audit-log.writer';
import { CreateWordCommand } from '../../src/contexts/vocabulary/application/commands/create-word.command';
import { CreateWordHandler } from '../../src/contexts/vocabulary/application/commands/create-word.handler';
import { UpdateWordCommand } from '../../src/contexts/vocabulary/application/commands/update-word.command';
import { UpdateWordHandler } from '../../src/contexts/vocabulary/application/commands/update-word.handler';
import type { DefinitionInput } from '../../src/contexts/vocabulary/domain/edit-word';
import {
  MediaKind,
  MediaPreset,
} from '../../src/contexts/media/domain/enums/media.enum';
import { MediaAssetEntity } from '../../src/contexts/media/infrastructure/entities/media-asset.entity';
import { MediaAssetRepository } from '../../src/contexts/media/infrastructure/repositories/media-asset.repository';
import { GetVocabularyWordByIdHandler } from '../../src/contexts/vocabulary/application/queries/get-vocabulary-word-by-id.handler';
import { GetVocabularyWordByIdQuery } from '../../src/contexts/vocabulary/application/queries/get-vocabulary-word-by-id.query';
import { ListWordsHandler } from '../../src/contexts/vocabulary/application/queries/list-words.handler';
import { ListWordsQuery } from '../../src/contexts/vocabulary/application/queries/list-words.query';
import { DefinitionEntity } from '../../src/contexts/vocabulary/infrastructure/entities/definition.entity';
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { MemoryStateEntity } from '../../src/contexts/vocabulary/infrastructure/entities/memory-state.entity';
import { ReviewLogEntity } from '../../src/contexts/vocabulary/infrastructure/entities/review-log.entity';
import { TopicEntity } from '../../src/contexts/vocabulary/infrastructure/entities/topic.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { StudyQueueRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/study-queue.repository';
import { VocabularyQueryRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/vocabulary-query.repository';
import { AdminWordRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/admin-word.repository';
import { VocabularyWordRepository } from '../../src/contexts/vocabulary/infrastructure/repositories/vocabulary-word.repository';
import { createTestDatabase, TestDatabase } from './support/test-database';

const noun: DefinitionInput = {
  partOfSpeech: 'noun',
  definition: { en: 'A thing', vi: 'đồ vật' },
  examples: [],
};
const own = {
  phoneticUs: '/əbˈdʒɛkt/',
  phoneticUk: null,
  audioUsUrl: 'https://audio.com/object-verb.mp3',
  audioUkUrl: null,
};
const verb: DefinitionInput = {
  ...noun,
  partOfSpeech: 'verb',
  pronunciation: own,
};
const source = { source: 'Wiktionary', license: 'CC BY-SA 4.0' };

describe('Definition pronunciation on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;
  let words: VocabularyWordRepository;
  let adminWords: AdminWordRepository;

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
      entities: ['src/contexts/*/infrastructure/entities/*.entity.ts'],
    }).initialize();
    words = new VocabularyWordRepository(dataSource.getRepository(WordEntity));
    const mediaAssets = dataSource.getRepository(MediaAssetEntity);
    const auditLog = new AuditLogWriter();
    adminWords = new AdminWordRepository(
      dataSource,
      auditLog,
      new MediaAssetRepository(mediaAssets, auditLog),
    );
    await mediaAssets.insert({
      kind: MediaKind.AUDIO,
      preset: MediaPreset.WORD_AUDIO,
      url: own.audioUsUrl,
      storageKey: 'object-verb',
      fileName: 'object-verb.mp3',
      mimeType: 'audio/mpeg',
      bytes: 1,
      checksum: 'x',
    });
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  const create = (definitions: DefinitionInput[], term = randomUUID()) =>
    new CreateWordHandler(adminWords).execute(
      new CreateWordCommand({ term, definitions }),
    );

  /** Edits the definitions in their stored order. */
  const update = async (wordId: string, definitions: DefinitionInput[]) => {
    const word = await adminWords.findById(wordId);
    if (!word) throw new Error('The word is missing.');
    return new UpdateWordHandler(adminWords).execute(
      new UpdateWordCommand(wordId, word.version, {
        term: word.term,
        cefrLevel: 'B1',
        definitions: definitions.map((definition, index) => ({
          ...definition,
          id: word.definitions[index].id,
        })),
      }),
    );
  };

  const stored = (wordId: string) =>
    dataSource
      .getRepository(DefinitionEntity)
      .find({ where: { wordId }, order: { orderIndex: 'ASC' } });

  const createSourced = async () => {
    const wordId = await create([noun, verb]);
    await dataSource.getRepository(DefinitionEntity).update(
      { wordId, orderIndex: 1 },
      {
        pronunciation: {
          ...own,
          sources: { phoneticUs: source, audioUsUrl: source },
        },
      },
    );
    return wordId;
  };

  it('should return it from every API that lists definitions', async () => {
    const term = randomUUID();
    const wordId = await create([noun, verb], term);
    const authorId = randomUUID();
    await dataSource.query(
      'INSERT INTO iam_users (id, email) VALUES ($1, $2)',
      [authorId, `${authorId}@example.com`],
    );
    const folder = await dataSource
      .getRepository(FolderEntity)
      .save({ name: { en: 'Mine' }, authorId });
    await dataSource
      .getRepository(FlashcardEntity)
      .save({ folderId: folder.id, wordId });
    const queries = new VocabularyQueryRepository(
      dataSource.getRepository(FolderEntity),
      dataSource.getRepository(FlashcardEntity),
      dataSource.getRepository(TopicEntity),
      dataSource.getRepository(MemoryStateEntity),
      dataSource.getRepository(ReviewLogEntity),
    );

    const detail = await new GetVocabularyWordByIdHandler(words).execute(
      new GetVocabularyWordByIdQuery(wordId),
    );
    const list = await new ListWordsHandler(words).execute(
      new ListWordsQuery(1, 10, term),
    );
    const queue = await new StudyQueueRepository(dataSource).findCards(
      { userId: authorId },
      [wordId],
    );
    const inFolder = await queries.findFolderWords(folder.id, undefined, 1, 10);

    for (const word of [detail, list.items[0], queue[0], inFolder.words[0]]) {
      expect(word.definitions.map((item) => item.pronunciation)).toEqual([
        null,
        own,
      ]);
    }
  });

  it('should keep it when an edit leaves it out', async () => {
    const wordId = await createSourced();
    const before = await stored(wordId);

    await update(wordId, [noun, { ...noun, partOfSpeech: 'verb' }]);

    expect(await stored(wordId)).toEqual(before);
  });

  it('should drop the source of a changed value only', async () => {
    const wordId = await createSourced();

    await update(wordId, [
      noun,
      { ...verb, pronunciation: { ...own, phoneticUs: '/ɒbˈdʒɛkt/' } },
    ]);

    const [, definition] = await stored(wordId);
    expect(definition.pronunciation).toEqual({
      ...own,
      phoneticUs: '/ɒbˈdʒɛkt/',
      sources: { audioUsUrl: source },
    });
  });

  it('should remove it when an edit sends null', async () => {
    const wordId = await createSourced();

    await update(wordId, [noun, { ...verb, pronunciation: null }]);

    const [, definition] = await stored(wordId);
    expect(definition.pronunciation).toBeNull();
  });

  it('should refuse it on the first definition and save nothing', async () => {
    const error = {
      code: 'VALIDATION_ERROR',
      httpStatus: 400,
      errors: [
        expect.objectContaining({ field: 'definitions.0.pronunciation' }),
      ],
    };
    const wordId = await createSourced();
    const before = await stored(wordId);
    const term = randomUUID();

    await expect(update(wordId, [verb, noun])).rejects.toMatchObject(error);
    await expect(create([verb], term)).rejects.toMatchObject(error);

    expect(await stored(wordId)).toEqual(before);
    expect(await words.findById(wordId)).toMatchObject({ cefrLevel: null });
    expect(await dataSource.getRepository(WordEntity).existsBy({ term })).toBe(
      false,
    );
  });
});
