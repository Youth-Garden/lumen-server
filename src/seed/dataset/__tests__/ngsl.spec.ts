import { parseNgslCsv } from '../ngsl';

const columns = { term: 'Word', rank: 'Rank' };

describe('parseNgslCsv', () => {
  it('should keep one-letter, accented and two-word terms', () => {
    const csv = 'Rank,Word\n1,a\n2,I\n3,café\n4,résumé\n5,ice  cream\n';

    const terms = parseNgslCsv(csv, columns).map((row) => row.term);

    expect(terms).toEqual(['a', 'I', 'café', 'résumé', 'ice cream']);
  });

  it('should find columns by name when their order changes', () => {
    expect(parseNgslCsv('Word,Note,Rank\nbook,x,7\n', columns)).toEqual([
      { term: 'book', rank: 7 },
    ]);
  });

  it('should restore words that the spreadsheet turned into booleans', () => {
    expect(parseNgslCsv('Word,Rank\nTRUE,1\nFALSE,#N/A\n', columns)).toEqual([
      { term: 'true', rank: 1 },
      { term: 'false', rank: null },
    ]);
  });

  it('should drop repeated words when only the letter case differs', () => {
    expect(parseNgslCsv('Word,Rank\nMay,1\nmay,2\n', columns)).toEqual([
      { term: 'May', rank: 1 },
    ]);
  });

  it('should throw when a column is missing', () => {
    expect(() => parseNgslCsv('Term,Rank\nbook,1\n', columns)).toThrow(
      'Missing column',
    );
  });

  it('should throw when a word is broken', () => {
    expect(() => parseNgslCsv('Word,Rank\ncaf�,1\n', columns)).toThrow(
      'Invalid NGSL row',
    );
  });
});
