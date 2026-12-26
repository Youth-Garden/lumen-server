import { parseCsv } from './csv';

export interface NgslRow {
  term: string;
  rank: number | null;
}

export interface NgslColumns {
  term: string;
  rank: string;
}

export function parseNgslCsv(text: string, columns: NgslColumns): NgslRow[] {
  const seen = new Set<string>();
  return parseCsv(text).flatMap((record) => {
    if (!(columns.term in record) || !(columns.rank in record)) {
      throw new Error(
        `Missing column "${columns.term}" or "${columns.rank}" in ${Object.keys(record).join(', ')}`,
      );
    }
    const cell = record[columns.term].normalize('NFC').replace(/\s+/g, ' ');
    // The published spreadsheets turn the words "true" and "false" into booleans.
    const term = /^(TRUE|FALSE)$/.test(cell) ? cell.toLowerCase() : cell;
    const rank =
      record[columns.rank] === '#N/A'
        ? null
        : Number.parseInt(record[columns.rank], 10);
    if (!/^[\p{L}][\p{L}' .-]*$/u.test(term) || Number.isNaN(rank)) {
      throw new Error(`Invalid NGSL row: ${JSON.stringify(record)}`);
    }
    const key = termKey(term);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ term, rank }];
  });
}

export function termKey(term: string): string {
  return term.toLowerCase();
}
