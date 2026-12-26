import { createHash } from 'crypto';
import { AppException } from '../../../shared/domain/exceptions';
import { Locale } from '../../../shared/domain/types/translation.type';
import { VocabEx } from './exceptions/vocabulary.exception';
import { CefrLevel } from './types/cefr-level';
import { PartOfSpeech } from './types/part-of-speech';
import type { WordContent } from './word-content';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;
export const MAX_PREVIEW_LIST = 200;

export const CSV_COLUMNS = [
  'term',
  'phoneticUs',
  'phoneticUk',
  'cefrLevel',
  'partOfSpeech',
  'definitionEn',
  'definitionVi',
  'exampleEn',
  'exampleVi',
  'synonyms',
  'antonyms',
] as const;

export enum ImportTranslationOrigin {
  AI = 'AI',
  HUMAN = 'HUMAN',
}

export interface CsvImportRowError {
  row: number;
  column: string;
  reason: string;
}

export interface PlannedImportExample {
  en: string;
  vi: string;
}

export interface PlannedImportDefinition {
  partOfSpeech: PartOfSpeech;
  en: string;
  vi: string;
  synonyms: string[];
  antonyms: string[];
  examples: PlannedImportExample[];
}

export interface PlannedImportWord {
  term: string;
  phoneticUs: string | null;
  phoneticUk: string | null;
  cefrLevel: CefrLevel | null;
  definitions: PlannedImportDefinition[];
}

export interface WordImportPlan {
  checksum: string;
  wordsToCreate: PlannedImportWord[];
  skipped: string[];
  errors: CsvImportRowError[];
}

const VALID_LEVELS = new Set<string>(Object.values(CefrLevel));
const VALID_POS = new Set<string>(Object.values(PartOfSpeech));
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
const ESCAPED_FORMULA_PREFIX = /^'[=+\-@\t\r]/;

export function sha256Hex(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

export function cleanTerm(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\p{Cc}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeCsvCell(value: string): string {
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function unescapeImportCell(value: string): string {
  return ESCAPED_FORMULA_PREFIX.test(value) ? value.slice(1) : value;
}

export function parseCsv(text: string): string[][] {
  const source = text.startsWith('\uFEFF') ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (field.length > 0) {
        throw new AppException(VocabEx.ImportInvalidFile);
      }
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (source[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

function splitRelationList(raw: string): string[] {
  if (!raw.trim()) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(';')) {
    const cleaned = cleanTerm(part);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

export function buildWordImportPlan(
  buffer: Buffer,
  existingTermsLower: Set<string>,
): WordImportPlan {
  if (buffer.length === 0) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }
  if (buffer.length > MAX_IMPORT_BYTES) {
    throw new AppException(VocabEx.ImportTooLarge);
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new AppException(VocabEx.ImportInvalidFile);
  }

  const rows = parseCsv(text);
  if (rows.length < 2) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }

  const header = rows[0].map((cell) => cell.trim());
  if (
    header.length !== CSV_COLUMNS.length ||
    CSV_COLUMNS.some((col, idx) => header[idx] !== col)
  ) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }

  const dataRows = rows.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }

  const errors: CsvImportRowError[] = [];
  const fileTermsLower = new Set<string>();

  const parsedRows = dataRows.map((rawRow, idx) => {
    const rowNum = idx + 2;
    const cell = (colIndex: number) =>
      unescapeImportCell(rawRow[colIndex] ?? '').trim();

    const term = cleanTerm(cell(0));
    const phoneticUs = cell(1) || null;
    const phoneticUk = cell(2) || null;
    const cefrLevelRaw = cell(3).toUpperCase();
    const partOfSpeechRaw = cell(4).toLowerCase();
    const definitionEn = cell(5);
    const definitionVi = cell(6);
    const exampleEn = cell(7);
    const exampleVi = cell(8);
    const synonyms = splitRelationList(cell(9));
    const antonyms = splitRelationList(cell(10));

    if (term.length >= 1 && term.length <= 100) {
      fileTermsLower.add(term.toLowerCase());
    }

    return {
      rowNum,
      columnCount: rawRow.length,
      term,
      phoneticUs,
      phoneticUk,
      cefrLevelRaw,
      partOfSpeechRaw,
      definitionEn,
      definitionVi,
      exampleEn,
      exampleVi,
      synonyms,
      antonyms,
    };
  });

  const knownTerms = new Set<string>([
    ...existingTermsLower,
    ...fileTermsLower,
  ]);
  const wordsMap = new Map<string, PlannedImportWord>();
  const skippedSet = new Set<string>();
  const skipped: string[] = [];

  for (const row of parsedRows) {
    let rowHasError = false;
    const fail = (column: string, reason: string) => {
      rowHasError = true;
      errors.push({ row: row.rowNum, column, reason });
    };

    if (row.columnCount !== CSV_COLUMNS.length) {
      fail('row', `expected ${CSV_COLUMNS.length} columns`);
      continue;
    }
    if (row.term.length < 1 || row.term.length > 100) {
      fail('term', 'must be 1 to 100 characters');
    }
    if (row.phoneticUs && row.phoneticUs.length > 100) {
      fail('phoneticUs', 'must be at most 100 characters');
    }
    if (row.phoneticUk && row.phoneticUk.length > 100) {
      fail('phoneticUk', 'must be at most 100 characters');
    }
    if (row.cefrLevelRaw && !VALID_LEVELS.has(row.cefrLevelRaw)) {
      fail('cefrLevel', 'must be A1, A2, B1, B2, C1, or C2');
    }
    if (!VALID_POS.has(row.partOfSpeechRaw)) {
      fail('partOfSpeech', 'invalid part of speech');
    }
    if (row.definitionEn.length < 1 || row.definitionEn.length > 1000) {
      fail('definitionEn', 'must be 1 to 1000 characters');
    }
    if (row.definitionVi.length < 1 || row.definitionVi.length > 1000) {
      fail('definitionVi', 'must be 1 to 1000 characters');
    }
    if (row.exampleEn || row.exampleVi) {
      if (row.exampleEn.length < 1 || row.exampleEn.length > 500) {
        fail('exampleEn', 'must be 1 to 500 characters when example is given');
      }
      if (row.exampleVi.length < 1 || row.exampleVi.length > 500) {
        fail('exampleVi', 'must be 1 to 500 characters when example is given');
      }
    }
    if (row.synonyms.length > 20) {
      fail('synonyms', 'at most 20 synonyms');
    }
    if (row.antonyms.length > 20) {
      fail('antonyms', 'at most 20 antonyms');
    }
    const termKey = row.term.toLowerCase();
    for (const syn of row.synonyms) {
      const key = syn.toLowerCase();
      if (key === termKey || !knownTerms.has(key)) {
        fail('synonyms', `unknown or self-referencing synonym "${syn}"`);
      }
    }
    for (const ant of row.antonyms) {
      const key = ant.toLowerCase();
      if (key === termKey || !knownTerms.has(key)) {
        fail('antonyms', `unknown or self-referencing antonym "${ant}"`);
      }
    }

    if (rowHasError) continue;

    if (existingTermsLower.has(termKey)) {
      if (!skippedSet.has(termKey)) {
        skippedSet.add(termKey);
        skipped.push(row.term);
      }
      continue;
    }

    let word = wordsMap.get(termKey);
    if (!word) {
      word = {
        term: row.term,
        phoneticUs: row.phoneticUs,
        phoneticUk: row.phoneticUk,
        cefrLevel: (row.cefrLevelRaw || null) as CefrLevel | null,
        definitions: [],
      };
      wordsMap.set(termKey, word);
    }

    let definition = word.definitions.find(
      (def) =>
        def.partOfSpeech === (row.partOfSpeechRaw as PartOfSpeech) &&
        def.en === row.definitionEn,
    );
    if (!definition) {
      if (word.definitions.length >= 20) {
        fail('definitionEn', 'at most 20 definitions per word');
        continue;
      }
      definition = {
        partOfSpeech: row.partOfSpeechRaw as PartOfSpeech,
        en: row.definitionEn,
        vi: row.definitionVi,
        synonyms: [...row.synonyms],
        antonyms: [...row.antonyms],
        examples: [],
      };
      word.definitions.push(definition);
    }

    if (row.exampleEn && row.exampleVi) {
      if (definition.examples.length >= 10) {
        fail('exampleEn', 'at most 10 examples per definition');
        continue;
      }
      definition.examples.push({ en: row.exampleEn, vi: row.exampleVi });
    }
  }

  return {
    checksum: sha256Hex(buffer),
    wordsToCreate: [...wordsMap.values()],
    skipped,
    errors,
  };
}

export function serializeWordsToCsv(words: WordContent[]): string {
  const lines: string[] = [CSV_COLUMNS.join(',')];

  for (const word of words) {
    if (word.definitions.length === 0) {
      lines.push(
        [
          word.term,
          word.phoneticUs ?? '',
          word.phoneticUk ?? '',
          word.cefrLevel ?? '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
      continue;
    }

    for (const def of word.definitions) {
      const synonyms = def.synonyms.map(({ term }) => term).join(';');
      const antonyms = def.antonyms.map(({ term }) => term).join(';');
      const examples =
        def.examples.length > 0
          ? def.examples
          : [{ sentence: { [Locale.EN]: '', [Locale.VI]: '' } }];

      for (const example of examples) {
        lines.push(
          [
            word.term,
            word.phoneticUs ?? '',
            word.phoneticUk ?? '',
            word.cefrLevel ?? '',
            def.partOfSpeech,
            def.definition[Locale.EN] ?? '',
            def.definition[Locale.VI] ?? '',
            example.sentence[Locale.EN] ?? '',
            example.sentence[Locale.VI] ?? '',
            synonyms,
            antonyms,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }
    }
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
