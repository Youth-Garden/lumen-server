import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomUUID } from 'crypto';
import type { AuditEntry } from '../../../../../shared/application/ports/audit-log.writer';
import { AuditTargetType } from '../../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../../shared/constants/enums';
import { AppException } from '../../../../../shared/domain/exceptions';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import type { WordContent } from '../../../domain/word-content';
import {
  BulkDeleteWordsDto,
  BulkWordImpactDto,
} from '../../dtos/bulk-word.dto';
import type {
  IAdminWordRepository,
  WordChanges,
} from '../../ports/admin-word.repository';
import { GetWordImpactHandler } from '../../queries/get-word-impact.handler';
import { GetWordImpactQuery } from '../../queries/get-word-impact.query';
import { BulkDeleteWordsCommand } from '../bulk-delete-words.command';
import { BulkDeleteWordsHandler } from '../bulk-delete-words.handler';

function createWord(id: string, term: string): WordContent {
  return {
    id,
    version: 1,
    term,
    phoneticUs: null,
    phoneticUk: null,
    audioUsUrl: null,
    audioUkUrl: null,
    cefrLevel: 'A1',
    imageUrl: null,
    sources: null,
    definitions: [],
  };
}

describe('Admin word delete and impact', () => {
  const createRepository = (overrides: {
    existing?: WordContent[];
    learners?: number;
    exists?: boolean;
  }) => {
    const deleteMany = jest.fn<Promise<void>, [WordContent[], AuditEntry[]]>(
      () => Promise.resolve(),
    );
    const changes: Partial<WordChanges> = {
      findByIds: jest.fn(() => Promise.resolve(overrides.existing ?? [])),
      countLearners: jest.fn(() => Promise.resolve(overrides.learners ?? 0)),
      deleteMany,
    };
    const repository: Partial<IAdminWordRepository> = {
      exists: jest.fn(() => Promise.resolve(overrides.exists ?? true)),
      findImpact: jest.fn(() =>
        Promise.resolve({
          folders: 2,
          privateFolders: 1,
          learners: overrides.learners ?? 3,
        }),
      ),
      change: <T>(work: (tx: WordChanges) => Promise<T>) =>
        work(changes as WordChanges),
    };
    return { repository: repository as IAdminWordRepository, deleteMany };
  };

  it('should delete existing words with a shared audit batchId and count unchanged missing ids', async () => {
    const first = createWord(randomUUID(), 'apple');
    const second = createWord(randomUUID(), 'banana');
    const missingId = randomUUID();
    const { repository, deleteMany } = createRepository({
      existing: [first, second],
      learners: 2,
    });
    const handler = new BulkDeleteWordsHandler(repository);

    const result = await handler.execute(
      new BulkDeleteWordsCommand([first.id, second.id, missingId], 2),
    );

    expect(result).toEqual({ changed: 2, unchanged: 1 });
    expect(deleteMany).toHaveBeenCalledTimes(1);
    const [deletedWords, auditEntries] = deleteMany.mock.calls[0];
    expect(deletedWords).toEqual([first, second]);
    expect(auditEntries).toHaveLength(2);
    expect(auditEntries[0].batchId).toBeDefined();
    expect(auditEntries[0].batchId).toBe(auditEntries[1].batchId);
    expect(auditEntries[0]).toMatchObject({
      action: Permission.VOCABULARY_DELETE,
      targetType: AuditTargetType.WORD,
      targetId: first.id,
      targetLabel: 'apple',
      after: null,
    });
  });

  it('should refuse bulk delete when more learners are affected than expected (AC-283)', async () => {
    const word = createWord(randomUUID(), 'apple');
    const { repository, deleteMany } = createRepository({
      existing: [word],
      learners: 4,
    });
    const handler = new BulkDeleteWordsHandler(repository);

    await expect(
      handler.execute(new BulkDeleteWordsCommand([word.id], 3)),
    ).rejects.toMatchObject(new AppException(VocabEx.DeleteImpactChanged));
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('should answer 404 when asking for the impact of a missing word', async () => {
    const { repository } = createRepository({ exists: false });
    const handler = new GetWordImpactHandler(repository);

    await expect(
      handler.execute(new GetWordImpactQuery(randomUUID())),
    ).rejects.toMatchObject(new AppException(VocabEx.WordNotFound));
  });

  it('should reject empty, duplicate, or oversized id lists for delete and impact DTOs', async () => {
    const id = randomUUID();
    const cases = [
      plainToInstance(BulkWordImpactDto, { ids: [] }),
      plainToInstance(BulkWordImpactDto, {
        ids: [id.toLowerCase(), id.toUpperCase()],
      }),
      plainToInstance(BulkWordImpactDto, {
        ids: Array.from({ length: 101 }, () => randomUUID()),
      }),
      plainToInstance(BulkDeleteWordsDto, {
        ids: [id],
        expectedLearners: -1,
      }),
    ];

    for (const dto of cases) {
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    }

    const valid = plainToInstance(BulkDeleteWordsDto, {
      ids: [id],
      expectedLearners: 0,
    });
    expect(await validate(valid)).toHaveLength(0);
  });
});
