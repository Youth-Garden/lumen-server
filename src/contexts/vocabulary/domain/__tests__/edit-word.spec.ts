import { TranslationStatus } from '../../../../shared/constants/enums';
import { createEmptyWord, editWord, type WordInput } from '../edit-word';
import type { DefinitionContent, WordContent } from '../word-content';

const source = { source: 'CMUdict', license: 'BSD' };
const big = { id: 'word-big', term: 'big' };

const definition = (
  id: string,
  changes: Partial<DefinitionContent> = {},
): DefinitionContent => ({
  id,
  partOfSpeech: 'noun',
  definition: { en: `en ${id}`, vi: `vi ${id}` },
  source: 'Wiktionary',
  sourceRef: `ref-${id}`,
  translationSource: 'Lumen',
  translationStatus: TranslationStatus.AI_REJECTED,
  reviewReason: 'UNNATURAL',
  pronunciation: null,
  synonyms: [],
  antonyms: [],
  examples: [
    {
      id: `${id}-example`,
      sentence: { en: `sentence ${id}`, vi: `câu ${id}` },
      source: 'Tatoeba',
      sourceRef: `example-ref-${id}`,
      attribution: { author: 'someone', license: 'CC BY 2.0' },
      translationStatus: TranslationStatus.SOURCED,
      reviewReason: null,
    },
  ],
  ...changes,
});

const word = (changes: Partial<WordContent> = {}): WordContent => ({
  ...createEmptyWord(),
  term: 'large',
  phoneticUs: '/us/',
  phoneticUk: '/uk/',
  audioUsUrl: '/us.mp3',
  cefrLevel: 'A2',
  sources: {
    cefrLevel: { ...source, estimated: true },
    phoneticUs: source,
    phoneticUk: source,
    audioUsUrl: source,
    relations: source,
  },
  definitions: [definition('1'), definition('2')],
  ...changes,
});

/** What the editor sends back when nothing was typed. */
const toInput = (content: WordContent): WordInput => ({
  term: content.term,
  definitions: content.definitions.map((item) => ({
    id: item.id,
    partOfSpeech: item.partOfSpeech,
    definition: { en: item.definition.en ?? '', vi: item.definition.vi ?? '' },
    synonyms: item.synonyms.map(({ term }) => term),
    antonyms: item.antonyms.map(({ term }) => term),
    examples: item.examples.map(({ id, sentence }) => ({
      id,
      sentence: { en: sentence.en ?? '', vi: sentence.vi ?? '' },
    })),
  })),
});

const errorAt = (field: string): unknown =>
  expect.objectContaining({
    code: 'VALIDATION_ERROR',
    errors: [expect.objectContaining({ field })],
  });

const failure = (run: () => unknown): unknown => {
  try {
    return run();
  } catch (error) {
    return error;
  }
};

describe('editWord', () => {
  it('should change nothing when the same values are sent back (AC-278)', () => {
    const current = word({
      definitions: [
        definition('1', { synonyms: [{ id: null, term: 'Outsider' }] }),
        definition('2'),
      ],
    });

    const edit = editWord(current, toInput(current), []);

    expect(edit).toEqual({
      word: current,
      closesContent: false,
      newImages: [],
      newAudio: [],
    });
  });

  it('should review only the item whose Vietnamese changed (AC-277, AC-278)', () => {
    const current = word();
    const input = toInput(current);
    input.definitions[0].definition.vi = 'nghĩa mới';

    const { word: edited, closesContent } = editWord(current, input, []);

    expect(edited.definitions).toEqual([
      {
        ...current.definitions[0],
        definition: { en: 'en 1', vi: 'nghĩa mới' },
        translationSource: null,
        translationStatus: TranslationStatus.HUMAN_REVIEWED,
        reviewReason: null,
      },
      current.definitions[1],
    ]);
    expect(closesContent).toBe(false);
  });

  it('should drop the source of rewritten English and close the content (AC-192)', () => {
    const current = word();
    const input = toInput(current);
    input.definitions[1].examples![0].sentence.en = 'A new sentence.';

    const { word: edited, closesContent } = editWord(current, input, []);

    expect(edited.definitions[1].examples[0]).toEqual({
      ...current.definitions[1].examples[0],
      sentence: { en: 'A new sentence.', vi: 'câu 2' },
      source: null,
      sourceRef: null,
      attribution: null,
    });
    expect(closesContent).toBe(true);
  });

  it.each([
    ['a definition', (input: WordInput) => input.definitions.pop()],
    [
      'an example',
      (input: WordInput) => {
        input.definitions[0].examples = [];
      },
    ],
  ])('should close the content when %s is removed', (_, change) => {
    const current = word();
    const input = toInput(current);
    change(input);

    expect(editWord(current, input, []).closesContent).toBe(true);
  });

  it('should keep the content open when an item without a source is removed', () => {
    const current = word({
      definitions: [
        definition('1'),
        definition('2', { sourceRef: null, examples: [] }),
      ],
    });
    const input = toInput(current);
    input.definitions.pop();

    expect(editWord(current, input, []).closesContent).toBe(false);
  });

  it('should drop the source of the changed field only (AC-279)', () => {
    const current = word();
    const { relations, ...sources } = current.sources ?? {};

    const { word: edited, newAudio } = editWord(
      current,
      { ...toInput(current), phoneticUk: '/new/', audioUsUrl: '/new.mp3' },
      [],
    );

    expect(edited).toMatchObject({ phoneticUs: '/us/', phoneticUk: '/new/' });
    expect(edited.sources).toEqual({
      cefrLevel: sources.cefrLevel,
      phoneticUs: source,
      relations,
    });
    expect(newAudio).toEqual(['/new.mp3']);
  });

  it('should confirm an estimated level without changing it (D-131)', () => {
    const current = word();

    const { word: edited } = editWord(
      current,
      { ...toInput(current), confirmCefrLevel: true },
      [],
    );

    expect(edited.cefrLevel).toBe('A2');
    expect(edited.sources).not.toHaveProperty('cefrLevel');
    expect(edited.sources).toHaveProperty('relations');
  });

  it('should link words of the bank and drop the source of the relations', () => {
    const current = word();
    const input = toInput(current);
    input.definitions[0].synonyms = ['BIG'];

    const { word: edited } = editWord(current, input, [big]);

    expect(edited.definitions[0].synonyms).toEqual([big]);
    expect(edited.sources).not.toHaveProperty('relations');
  });

  it('should add items in the order they are sent, as reviewed', () => {
    const current = word();
    const input = toInput(current);
    input.definitions.unshift({
      partOfSpeech: 'verb',
      definition: { en: 'to grow', vi: 'lớn lên' },
    });

    const { definitions } = editWord(current, input, []).word;

    expect(definitions.slice(1)).toEqual(current.definitions);
    expect(definitions[0]).toMatchObject({
      sourceRef: null,
      translationStatus: TranslationStatus.HUMAN_REVIEWED,
      examples: [],
    });
  });

  it.each<[string, string, (input: WordInput) => void]>([
    [
      'an id of another word (AC-281)',
      'definitions.0.id',
      (input) => (input.definitions[0].id = 'other'),
    ],
    [
      'an id sent twice',
      'definitions.1.id',
      (input) => (input.definitions[1].id = '1'),
    ],
    [
      'an example of another definition',
      'definitions.0.examples.0.id',
      (input) => (input.definitions[0].examples![0].id = '2-example'),
    ],
    [
      'a synonym that is not a word',
      'definitions.0.synonyms.0',
      (input) => (input.definitions[0].synonyms = ['nothing']),
    ],
    [
      'the word itself as antonym',
      'definitions.0.antonyms.0',
      (input) => (input.definitions[0].antonyms = ['large']),
    ],
    [
      'empty Vietnamese that was not empty',
      'definitions.0.definition.vi',
      (input) => (input.definitions[0].definition.vi = ''),
    ],
    [
      'an own pronunciation on the first definition (AC-358)',
      'definitions.0.pronunciation',
      (input) =>
        (input.definitions[0].pronunciation = {
          phoneticUs: '/x/',
          phoneticUk: null,
          audioUsUrl: null,
          audioUkUrl: null,
        }),
    ],
  ])('should refuse %s', (_, field, change) => {
    const current = word();
    const input = toInput(current);
    change(input);

    expect(
      failure(() =>
        editWord(current, input, [{ id: current.id, term: 'large' }]),
      ),
    ).toEqual(errorAt(field));
  });

  it('should refuse to move an own pronunciation to the first place (AC-358)', () => {
    const pronunciation = {
      phoneticUs: '/x/',
      phoneticUk: null,
      audioUsUrl: null,
      audioUkUrl: null,
      sources: {},
    };
    const current = word({
      definitions: [definition('1'), definition('2', { pronunciation })],
    });
    const input = toInput(current);

    expect(editWord(current, input, []).word).toEqual(current);
    input.definitions.reverse();
    expect(failure(() => editWord(current, input, []))).toEqual(
      errorAt('definitions.0.pronunciation'),
    );
  });

  it('should keep Vietnamese empty where it was empty', () => {
    const current = word({
      definitions: [definition('1', { definition: { en: 'en 1' } })],
    });

    expect(editWord(current, toInput(current), []).word).toEqual(current);
  });
});
