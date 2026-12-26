import { randomUUID } from 'crypto';
import {
  buildWordImportPlan,
  CSV_COLUMNS,
  escapeCsvCell,
  serializeWordsToCsv,
  unescapeImportCell,
} from '../word-csv';
import type { WordContent } from '../word-content';

const HEADER = CSV_COLUMNS.join(',');

describe('word-csv', () => {
  it('should prefix formula-starting cells on export and strip the prefix on import (AC-351, AC-350)', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+1')).toBe("'+1");
    expect(escapeCsvCell('-1')).toBe("'-1");
    expect(escapeCsvCell('@cmd')).toBe("'@cmd");
    expect(unescapeImportCell("'=SUM(A1:A2)")).toBe('=SUM(A1:A2)');
    expect(unescapeImportCell("'normal")).toBe("'normal");
  });

  it('should round-trip exported words including definitions, examples, and relations (AC-350)', () => {
    const happyId = randomUUID();
    const joyfulId = randomUUID();
    const words: WordContent[] = [
      {
        id: happyId,
        version: 1,
        term: 'happy',
        phoneticUs: '/ˈhæpi/',
        phoneticUk: '/ˈhæpi/',
        audioUsUrl: null,
        audioUkUrl: null,
        cefrLevel: 'A1',
        imageUrl: null,
        sources: null,
        definitions: [
          {
            id: randomUUID(),
            partOfSpeech: 'adjective',
            definition: { en: 'feeling pleasure', vi: 'vui vẻ' },
            source: null,
            sourceRef: null,
            translationSource: null,
            translationStatus: null,
            reviewReason: null,
            pronunciation: null,
            synonyms: [{ id: joyfulId, term: 'joyful' }],
            antonyms: [],
            examples: [
              {
                id: randomUUID(),
                sentence: { en: 'I am happy.', vi: 'Tôi vui.' },
                source: null,
                sourceRef: null,
                attribution: null,
                translationStatus: null,
                reviewReason: null,
              },
              {
                id: randomUUID(),
                sentence: {
                  en: 'She looks happy, really.',
                  vi: 'Cô ấy trông vui, thật đấy.',
                },
                source: null,
                sourceRef: null,
                attribution: null,
                translationStatus: null,
                reviewReason: null,
              },
            ],
          },
        ],
      },
      {
        id: joyfulId,
        version: 1,
        term: 'joyful',
        phoneticUs: null,
        phoneticUk: null,
        audioUsUrl: null,
        audioUkUrl: null,
        cefrLevel: 'B1',
        imageUrl: null,
        sources: null,
        definitions: [
          {
            id: randomUUID(),
            partOfSpeech: 'adjective',
            definition: { en: 'full of joy', vi: 'tràn ngập niềm vui' },
            source: null,
            sourceRef: null,
            translationSource: null,
            translationStatus: null,
            reviewReason: null,
            pronunciation: null,
            synonyms: [{ id: happyId, term: 'happy' }],
            antonyms: [],
            examples: [],
          },
        ],
      },
    ];

    const csv = serializeWordsToCsv(words);
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const plan = buildWordImportPlan(Buffer.from(csv, 'utf8'), new Set());
    expect(plan.errors).toEqual([]);
    expect(plan.skipped).toEqual([]);
    expect(plan.wordsToCreate).toHaveLength(2);
    expect(plan.wordsToCreate[0]).toEqual({
      term: 'happy',
      phoneticUs: '/ˈhæpi/',
      phoneticUk: '/ˈhæpi/',
      cefrLevel: 'A1',
      definitions: [
        {
          partOfSpeech: 'adjective',
          en: 'feeling pleasure',
          vi: 'vui vẻ',
          synonyms: ['joyful'],
          antonyms: [],
          examples: [
            { en: 'I am happy.', vi: 'Tôi vui.' },
            {
              en: 'She looks happy, really.',
              vi: 'Cô ấy trông vui, thật đấy.',
            },
          ],
        },
      ],
    });
  });

  it('should skip existing words and report row errors for unknown synonyms (AC-345, AC-346)', () => {
    const csv = [
      HEADER,
      'apple,,,A1,noun,a fruit,quả táo,,,,',
      'bright,,,A2,adjective,shining,sáng,,,nonexistent,',
    ].join('\n');

    const plan = buildWordImportPlan(
      Buffer.from(csv, 'utf8'),
      new Set(['apple']),
    );

    expect(plan.skipped).toEqual(['apple']);
    expect(plan.wordsToCreate).toEqual([]);
    expect(plan.errors).toEqual([
      {
        row: 3,
        column: 'synonyms',
        reason: 'unknown or self-referencing synonym "nonexistent"',
      },
    ]);
  });
});
