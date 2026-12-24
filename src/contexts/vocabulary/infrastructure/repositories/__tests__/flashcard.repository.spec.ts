import { QueryFailedError, Repository } from 'typeorm';
import { AppException } from '../../../../../shared/domain/exceptions';
import { Flashcard } from '../../../domain/aggregates/flashcard.aggregate';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import { FlashcardEntity } from '../../entities/flashcard.entity';
import { FlashcardRepository } from '../flashcard.repository';

describe('FlashcardRepository', () => {
  const setup = (constraint: string) => {
    const error = new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error('duplicate key'), { constraint }),
    );
    const repo = new Repository(FlashcardEntity, {} as never);
    jest.spyOn(repo, 'save').mockRejectedValue(error);
    return { error, repository: new FlashcardRepository(repo) };
  };

  it('should report a duplicate card when a concurrent insert wins', async () => {
    const { repository } = setup('idx_flashcards_folder_word');

    await expect(repository.save(Flashcard.create('f', 'w'))).rejects.toThrow(
      new AppException(VocabEx.FlashcardAlreadyExists),
    );
  });

  it('should rethrow other database errors', async () => {
    const { repository, error } = setup('fk_other');

    await expect(repository.save(Flashcard.create('f', 'w'))).rejects.toBe(
      error,
    );
  });
});
