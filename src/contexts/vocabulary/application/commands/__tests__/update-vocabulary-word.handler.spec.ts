import { AppException } from '../../../../../shared/domain/exceptions';
import { VocabularyWord } from '../../../domain/aggregates/vocabulary-word.aggregate';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import { UpdateVocabularyWordCommand } from '../update-vocabulary-word.command';
import { UpdateVocabularyWordHandler } from '../update-vocabulary-word.handler';

describe('UpdateVocabularyWordHandler', () => {
  const repository = {
    save: jest.fn(),
    findById: jest.fn(),
    findByTerm: jest.fn(),
    findRandom: jest.fn(),
    findAll: jest.fn(),
    delete: jest.fn(),
  };
  const handler = new UpdateVocabularyWordHandler(repository);
  const createWord = () => VocabularyWord.create('apple', null, null, null, []);

  beforeEach(() => jest.resetAllMocks());

  it('should allow changing the letter case of the same word', async () => {
    const word = createWord();
    repository.findById.mockResolvedValue(word);
    repository.findByTerm.mockResolvedValue(word);

    await handler.execute(new UpdateVocabularyWordCommand(word.id, 'Apple'));

    expect(word.term).toBe('Apple');
    expect(repository.save).toHaveBeenCalledWith(
      word,
      expect.objectContaining({ action: 'vocabulary.update' }),
    );
  });

  it('should reject a term that belongs to another word', async () => {
    const word = createWord();
    repository.findById.mockResolvedValue(word);
    repository.findByTerm.mockResolvedValue(createWord());

    await expect(
      handler.execute(new UpdateVocabularyWordCommand(word.id, 'Apple')),
    ).rejects.toThrow(new AppException(VocabEx.WordAlreadyExists));
    expect(repository.save).not.toHaveBeenCalled();
  });
});
