import { TranslationStatus } from '../../../shared/constants/enums';
import { PartOfSpeech } from '../../../contexts/vocabulary/domain/types/part-of-speech';
import { DatasetSense, DatasetWord } from '../dataset.types';
import { findWordProblems } from '../quality';

function createSense(overrides: Partial<DatasetSense> = {}): DatasetSense {
  return {
    ref: 'sense-1',
    partOfSpeech: PartOfSpeech.VERB,
    pronunciation: null,
    definition: { en: 'write something down', vi: 'ghi lại' },
    source: 'AI',
    translationSource: 'AI',
    translationStatus: TranslationStatus.AI_UNREVIEWED,
    synonyms: [],
    antonyms: [],
    examples: [],
    ...overrides,
  };
}

function findProblems(overrides: Partial<DatasetWord>): string {
  const source = { source: 'test', license: 'test' };
  const word: DatasetWord = {
    term: 'record',
    frequencyRank: null,
    cefrLevel: null,
    phoneticUs: '/rɪˈkɔːrd/',
    phoneticUk: '/rɪˈkɔːd/',
    imageUrl: null,
    sources: { phoneticUs: source, phoneticUk: source },
    topicId: 'common',
    lists: {},
    senses: [createSense()],
    ...overrides,
  };
  return findWordProblems(word, new Set([word.term])).join('\n');
}

describe('findWordProblems', () => {
  it('should find nothing when the word follows every rule', () => {
    const own = {
      phoneticUs: '/ˈrekɚd/',
      phoneticUk: '/ˈrekɔːd/',
      sources: {},
    };
    const noun = createSense({
      ref: 'sense-2',
      partOfSpeech: PartOfSpeech.NOUN,
      pronunciation: own,
    });

    expect(findProblems({ senses: [createSense(), noun] })).toBe('');
  });

  it('should report a number when it is not a numeral', () => {
    const senses = [createSense({ partOfSpeech: PartOfSpeech.NOUN })];

    expect(findProblems({ term: 'nine', senses })).toContain('not a numeral');
  });

  it('should report a verb when the stress is on its prefix', () => {
    expect(
      findProblems({ term: 'overcome', phoneticUs: '/ˈoʊvɚˌkʌm/' }),
    ).toContain('stressed on its prefix');
  });

  it.each([
    ['/ɚˈaʊnd/', 'before a vowel'],
    ['/ˌɪnˈvaɪt/', 'short prefix'],
  ])('should report %s when a notation rule is broken', (phoneticUs, text) => {
    expect(findProblems({ phoneticUs })).toContain(text);
  });

  it('should report an own pronunciation when it equals that of the word', () => {
    const pronunciation = {
      phoneticUs: '/rɪˈkɔːrd/',
      phoneticUk: '/rɪˈkɔːd/',
      sources: {},
    };
    const second = createSense({
      ref: 'sense-2',
      partOfSpeech: PartOfSpeech.NOUN,
      pronunciation,
    });

    expect(findProblems({ senses: [createSense(), second] })).toContain(
      'repeats the pronunciation',
    );
    expect(findProblems({ senses: [second] })).toContain('first sense');
  });

  it('should report meanings when they are hyphenated or repeated', () => {
    const hyphenated = createSense({
      definition: { en: 'a machine', vi: 'rô-bốt' },
    });

    expect(findProblems({ senses: [hyphenated] })).toContain('hyphenated');
    expect(
      findProblems({ senses: [createSense(), createSense({ ref: 'other' })] }),
    ).toContain('same meaning');
  });
});
