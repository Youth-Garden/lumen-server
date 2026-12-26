import { TranslationStatus } from '../../../../../shared/constants/enums';
import {
  sortByOrderIndex,
  toWordDefinition,
} from '../word-definition.response.dto';

const example = {
  id: 'ex-1',
  sentence: { en: 'I ate an apple.', vi: 'Tôi đã ăn một quả táo.' },
  orderIndex: 0,
  translationStatus: null,
  source: null,
  sourceRef: null,
  attribution: null,
};

const definition = {
  id: 'def-1',
  partOfSpeech: 'noun',
  definition: { en: 'A fruit', vi: 'quả táo' },
  orderIndex: 0,
  translationStatus: TranslationStatus.AI_UNREVIEWED,
  pronunciation: null,
  examples: [example],
};

describe('word definition response', () => {
  it('should sort by order index and keep ties in a stable order', () => {
    const items = [
      { id: 'c', orderIndex: 1 },
      { id: 'b', orderIndex: 0 },
      { id: 'a', orderIndex: 0 },
    ];

    expect(sortByOrderIndex(items).map(({ id }) => id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('should return examples in order', () => {
    const result = toWordDefinition({
      ...definition,
      examples: [{ ...example, id: 'ex-2', orderIndex: 1 }, example],
    });

    expect(result.translationStatus).toBe(TranslationStatus.AI_UNREVIEWED);
    expect(result.examples.map(({ id }) => id)).toEqual(['ex-1', 'ex-2']);
  });

  it('should return the own pronunciation without its sources', () => {
    const fields = {
      phoneticUs: '/əbˈdʒɛkt/',
      phoneticUk: null,
      audioUsUrl: null,
      audioUkUrl: null,
    };

    expect(toWordDefinition(definition).pronunciation).toBeNull();
    expect(
      toWordDefinition({
        ...definition,
        pronunciation: {
          ...fields,
          sources: { phoneticUs: { source: 'Wiktionary', license: 'CC' } },
        },
      }).pronunciation,
    ).toEqual(fields);
  });

  it('should return a null attribution when the example has no source', () => {
    expect(toWordDefinition(definition).examples[0].attribution).toBeNull();
  });

  it('should return every attribution field when the example has a source', () => {
    const result = toWordDefinition({
      ...definition,
      examples: [
        {
          ...example,
          source: 'Tatoeba',
          sourceRef: '123',
          attribution: { author: 'an', license: 'CC BY 2.0 FR' },
        },
      ],
    });

    expect(result.examples[0].attribution).toEqual({
      source: 'Tatoeba',
      sourceRef: '123',
      author: 'an',
      license: 'CC BY 2.0 FR',
      translationRef: null,
      translationAuthor: null,
    });
  });

  it('should hide rejected Vietnamese definition text and omit rejected examples (AC-289)', () => {
    const result = toWordDefinition({
      ...definition,
      translationStatus: TranslationStatus.AI_REJECTED,
      examples: [
        example,
        {
          ...example,
          id: 'ex-rejected',
          orderIndex: 1,
          translationStatus: TranslationStatus.AI_REJECTED,
        },
      ],
    });

    expect(result.definition).toEqual({ en: 'A fruit', vi: '' });
    expect(result.examples.map(({ id }) => id)).toEqual(['ex-1']);
  });
});
