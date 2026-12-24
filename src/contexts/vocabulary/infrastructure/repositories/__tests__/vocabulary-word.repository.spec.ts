import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { AuditTargetType } from '../../../../../shared/application/ports/audit-log.writer';
import { AppException } from '../../../../../shared/domain/exceptions';
import { VocabularyWord } from '../../../domain/aggregates/vocabulary-word.aggregate';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import { WordEntity } from '../../entities/word.entity';
import { VocabularyWordRepository } from '../vocabulary-word.repository';

const AUDIT = {
  action: 'vocabulary.create',
  targetType: AuditTargetType.WORD,
  targetId: 'word-1',
  before: null,
  after: {},
};

describe('VocabularyWordRepository', () => {
  const word = VocabularyWord.create('Apple', null, null, null, []);

  const setup = (constraint: string) => {
    const error = new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error('duplicate key'), { constraint }),
    );
    const dataSource = new DataSource({ type: 'postgres' });
    jest.spyOn(dataSource, 'transaction').mockRejectedValue(error);
    const repo = new Repository(WordEntity, dataSource.manager);
    return {
      error,
      repository: new VocabularyWordRepository(repo, dataSource, {
        write: () => Promise.resolve(),
      }),
    };
  };

  it('should report an existing word when the term differs only by case', async () => {
    const { repository } = setup('uq_words_term_lower');

    await expect(repository.save(word, AUDIT)).rejects.toThrow(
      new AppException(VocabEx.WordAlreadyExists),
    );
  });

  it('should rethrow other database errors', async () => {
    const { repository, error } = setup('fk_other');

    await expect(repository.save(word, AUDIT)).rejects.toBe(error);
  });
});
