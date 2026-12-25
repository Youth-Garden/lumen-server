import { VocabularyWord } from '../vocabulary-word.aggregate';
import { VocabularyDefinition } from '../../entities/vocabulary-definition.entity';

describe('VocabularyWord Aggregate', () => {
  const mockDefinition = new VocabularyDefinition(
    'def-1',
    'noun',
    { en: 'A fruit', vi: 'Một loại quả' },
    0,
  );

  describe('restore', () => {
    it('should restore an existing vocabulary word aggregate', () => {
      const existingId = 'word-uuid-123';
      const word = VocabularyWord.restore(
        existingId,
        'Banana',
        '/bəˈnɑː.nə/',
        null,
        'A1',
        [mockDefinition],
      );

      expect(word.id).toBe(existingId);
      expect(word.term).toBe('Banana');
      expect(word.cefrLevel).toBe('A1');
    });
  });
});
