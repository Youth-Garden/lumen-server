import { TranslationStatus } from '../../../shared/constants/enums';
import { buildDataset, DatasetInputs } from '../build-dataset';
import { parseCefrProfile } from '../cefr';
import { PartOfSpeech } from '../../../contexts/vocabulary/domain/types/part-of-speech';
import { WordListId } from '../dataset.types';
import type { Oewn } from '../oewn';
import { parseBritfone, parseCmudict } from '../pronunciation';
import { COMMON_TOPIC } from '../topics';

const oewn: Oewn = {
  senses: new Map([
    [
      'big',
      [
        {
          id: 'big-1',
          synsetId: 'large',
          partOfSpeech: 'adjective',
          antonyms: ['small'],
        },
      ],
    ],
  ]),
  synsets: new Map([
    [
      'large',
      {
        definition: 'above average in size',
        lexfile: 'adj.all',
        members: ['big', 'large'],
        hypernyms: [],
        examples: [],
      },
    ],
  ]),
};

function createInputs(overrides: Partial<DatasetInputs> = {}): DatasetInputs {
  return {
    lists: new Map([
      [
        WordListId.NGSL,
        [
          { term: 'big', rank: 1 },
          { term: 'wow', rank: 2 },
        ],
      ],
    ]),
    cefrJ: parseCefrProfile('headword,pos,CEFR\nbig,adjective,A1\n'),
    octanove: new Map(),
    cmudict: parseCmudict(
      'big B IH1 G\nwow W AW1\nlarge L AA1 R JH\nsmall S M AO1 L\n',
    ),
    britfone: parseBritfone('big, b ˈɪ g\n'),
    oewn,
    wiktionary: new Map([
      [
        'big',
        [{ term: 'big', pos: 'adj', vi: ['to'], us: [], uk: [], forms: [] }],
      ],
    ]),
    sentences: new Map([
      ['10', { id: '10', text: 'That is a big house.', author: 'ann' }],
      [
        '11',
        {
          id: '11',
          text: 'He has a big dog.',
          author: 'bob',
          translation: {
            id: '12',
            text: 'Anh ấy có con chó to.',
            author: 'chi',
          },
        },
      ],
    ]),
    senses: new Map([
      [
        'big',
        [{ ref: 'big-1', partOfSpeech: '', definition: '', meaning: 'to' }],
      ],
      [
        'wow',
        [
          {
            ref: 'lumen:wow:1',
            partOfSpeech: 'interjection',
            definition: 'used to show surprise',
            meaning: 'ôi, chà',
          },
        ],
      ],
    ]),
    examples: new Map([
      [
        'big',
        [
          {
            ref: 'big-1',
            sentenceId: '10',
            translation: 'Kia là ngôi nhà to.',
          },
          { ref: 'big-1', sentenceId: '11', translation: '' },
        ],
      ],
    ]),
    topicOverrides: new Map(),
    images: new Map([['big-1', 'big']]),
    pronunciationOverrides: { words: {}, senses: {}, heteronyms: [] },
    ...overrides,
  };
}

describe('buildDataset', () => {
  it('should produce the same output when the inputs are the same', () => {
    expect(JSON.stringify(buildDataset(createInputs()))).toBe(
      JSON.stringify(buildDataset(createInputs())),
    );
  });

  it('should attach relations and sources to the matching sense', () => {
    const [big] = buildDataset(createInputs()).words;

    expect(big).toMatchObject({
      cefrLevel: 'A1',
      phoneticUs: '/bɪɡ/',
      phoneticUk: '/bɪɡ/',
      imageUrl: '/images/vocabulary/words/big.webp',
      sources: { cefrLevel: { source: 'CEFR-J Vocabulary Profile 1.5' } },
      senses: [
        {
          partOfSpeech: PartOfSpeech.ADJECTIVE,
          synonyms: ['large'],
          antonyms: ['small'],
          translationStatus: TranslationStatus.SOURCED,
        },
      ],
    });
  });

  it('should leave missing fields empty and list them', () => {
    const { words, missing } = buildDataset(createInputs());

    expect(words[1]).toMatchObject({
      cefrLevel: null,
      phoneticUk: null,
      topicId: COMMON_TOPIC.id,
    });
    expect(missing).toMatchObject({
      cefrLevel: ['wow'],
      phoneticUk: ['wow'],
      examples: [{ term: 'wow', found: 0 }],
    });
  });

  it('should credit both authors only when the translation is from Tatoeba', () => {
    const [big] = buildDataset(createInputs()).words;

    expect(big.senses[0].examples).toMatchObject([
      {
        attribution: { author: 'ann', translationAuthor: null },
        translationStatus: TranslationStatus.AI_UNREVIEWED,
      },
      {
        attribution: { author: 'bob', translationAuthor: 'chi' },
        translationStatus: TranslationStatus.SOURCED,
      },
    ]);
  });

  it('should refuse to export when a meaning breaks a quality rule', () => {
    const senses = createInputs().senses;
    senses.set('big', [
      { ref: 'big-1', partOfSpeech: '', definition: '', meaning: 'big' },
    ]);

    expect(() => buildDataset(createInputs({ senses }))).toThrow(
      'repeats the English',
    );
  });

  it('should refuse to export when an example does not contain the word', () => {
    const sentences = createInputs().sentences;
    sentences.set('10', {
      id: '10',
      text: 'That is a nice house.',
      author: 'ann',
    });

    expect(() => buildDataset(createInputs({ sentences }))).toThrow(
      'word is not in',
    );
  });

  it('should throw when a word has no curated sense', () => {
    const senses = createInputs().senses;
    senses.delete('wow');

    expect(() => buildDataset(createInputs({ senses }))).toThrow(
      '"wow" has no curated sense',
    );
  });

  it('should throw when a topic override names an unknown topic', () => {
    const topicOverrides = new Map([['wow', 'surprises']]);

    expect(() => buildDataset(createInputs({ topicOverrides }))).toThrow(
      'unknown topic "surprises"',
    );
  });

  it('should prefer the Wiktionary entry with the same part of speech when overridden', () => {
    const entry = { term: 'big', vi: ['to'], uk: [], forms: [] };
    const wiktionary = new Map([
      [
        'big',
        [
          { ...entry, pos: 'noun', us: ['/biːɡ/'] },
          { ...entry, pos: 'adj', us: ['/bɪɡ/'] },
        ],
      ],
    ]);
    const [big] = buildDataset(
      createInputs({
        wiktionary,
        pronunciationOverrides: {
          words: { us: { big: 'wiktionary' }, uk: { big: null } },
          senses: {},
          heteronyms: [],
        },
      }),
    ).words;

    expect(big.phoneticUs).toBe('/bɪɡ/');
    expect(big.sources.phoneticUs?.source).toBe('English Wiktionary');
    expect(big.phoneticUk).toBeNull();
  });

  describe('own pronunciation of a sense', () => {
    const verb = {
      ref: 'lumen:big:1',
      partOfSpeech: 'verb',
      definition: 'make larger',
      meaning: 'làm to ra',
    };
    const senses = createInputs().senses;
    senses.set('big', [...(senses.get('big') ?? []), verb]);
    const cmudict = parseCmudict('big B IH1 G\nbig(1) B AY1 G\nwow W AW1\n');
    const pronounce = (
      overrides: Partial<DatasetInputs['pronunciationOverrides']>,
    ) =>
      buildDataset(
        createInputs({
          senses,
          cmudict,
          pronunciationOverrides: {
            words: {},
            senses: {},
            heteronyms: [],
            ...overrides,
          },
        }),
      ).words[0].senses.map((sense) => sense.pronunciation?.phoneticUs);

    it('should be set when the sense sounds different from the word', () => {
      expect(pronounce({ senses: { us: { 'lumen:big:1': 1 } } })).toEqual([
        undefined,
        '/baɪɡ/',
      ]);
    });

    it('should be empty when a heteronym has the same sound for both', () => {
      expect(pronounce({ heteronyms: ['big'] })).toEqual([
        undefined,
        undefined,
      ]);
    });
  });
});
