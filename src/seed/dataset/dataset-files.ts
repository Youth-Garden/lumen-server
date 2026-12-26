import * as fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { CuratedExample, Dataset, DatasetInputs } from './build-dataset';
import { parseCefrProfile } from './cefr';
import type { WordListId } from './dataset.types';
import { WORD_LISTS } from './folders';
import { NgslRow, parseNgslCsv, termKey } from './ngsl';
import { parseOewn } from './oewn';
import { DATASET_FILES } from './paths';
import {
  parseBritfone,
  parseCmudict,
  PronunciationOverrides,
} from './pronunciation';
import { parseCuratedSenses } from './senses';
import type { TatoebaSnapshot } from './sentences';
import { LockedSource, sha256, SourceReader } from './sources';
import { parseTsv } from './tsv';
import { groupByTerm, WiktionaryEntry } from './wiktionary';

export function readInputs(reader: SourceReader): DatasetInputs {
  const lists = new Map<WordListId, NgslRow[]>();
  for (const { id, columns, encoding } of WORD_LISTS) {
    const rows = parseNgslCsv(reader.read(id).toString(encoding), columns);
    reader.checkRows(id, rows.length);
    lists.set(id, rows);
  }
  const cefrJ = parseCefrProfile(reader.read('cefr-j').toString('utf8'));
  reader.checkRows('cefr-j', cefrJ.size);
  const octanove = parseCefrProfile(reader.read('octanove').toString('utf8'));
  reader.checkRows('octanove', octanove.size);
  const cmudict = parseCmudict(reader.read('cmudict').toString('utf8'));
  reader.checkRows('cmudict', cmudict.size);
  const britfone = parseBritfone(reader.read('britfone').toString('utf8'));
  reader.checkRows('britfone', britfone.size);
  const oewn = parseOewn(gunzipSync(reader.read('oewn')).toString('utf8'));
  reader.checkRows('oewn', oewn.synsets.size);

  return {
    lists,
    cefrJ,
    octanove,
    cmudict,
    britfone,
    oewn,
    wiktionary: groupByTerm(
      readJsonLines<WiktionaryEntry>(DATASET_FILES.wiktionary),
    ),
    sentences: new Map(
      readJsonLines<TatoebaSnapshot>(DATASET_FILES.tatoeba).map((item) => [
        item.id,
        item,
      ]),
    ),
    senses: parseCuratedSenses(readText(DATASET_FILES.senses)),
    examples: parseCuratedExamples(readText(DATASET_FILES.examples)),
    topicOverrides: new Map(
      parseTsv(readText(DATASET_FILES.topicOverrides)).map((row) => [
        termKey(row.term),
        row.topicId,
      ]),
    ),
    images: new Map(
      parseTsv(readText(DATASET_FILES.images)).map((row) => [
        row.ref,
        row.slug,
      ]),
    ),
    pronunciationOverrides: JSON.parse(
      readText(DATASET_FILES.pronunciation),
    ) as PronunciationOverrides,
  };
}

function parseCuratedExamples(text: string): Map<string, CuratedExample[]> {
  const byTerm = new Map<string, CuratedExample[]>();
  for (const { term, ref, sentenceId, translation } of parseTsv(text)) {
    const key = termKey(term);
    byTerm.set(key, [
      ...(byTerm.get(key) ?? []),
      { ref, sentenceId, translation },
    ]);
  }
  return byTerm;
}

export function serializeDataset(
  dataset: Dataset,
  sources: LockedSource[],
): Record<'words' | 'folders' | 'missing' | 'manifest', string> {
  const words = dataset.words
    .map((word) => `${JSON.stringify(word)}\n`)
    .join('');
  const folders = toJson(dataset.folders);
  const missing = toJson(dataset.missing);
  const senses = dataset.words.flatMap((word) => word.senses);
  const examples = senses.flatMap((sense) => sense.examples);
  const manifest = toJson({
    version: DATASET_VERSION,
    counts: {
      words: dataset.words.length,
      senses: senses.length,
      examples: examples.length,
      folders: dataset.folders.length,
      flashcards: dataset.folders
        .flatMap((folder) => folder.topics)
        .reduce((total, topic) => total + topic.terms.length, 0),
    },
    files: {
      'words.jsonl': sha256(words),
      'folders.json': sha256(folders),
      'missing.json': sha256(missing),
    },
    inputs: {
      ...Object.fromEntries(sources.map((item) => [item.file, item.sha256])),
      'wiktionary-en.jsonl': sha256(readText(DATASET_FILES.wiktionary)),
      'tatoeba.jsonl': sha256(readText(DATASET_FILES.tatoeba)),
    },
  });
  return { words, folders, missing, manifest };
}

export const DATASET_VERSION = '1.0.0';

export function readText(file: string): string {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

export function readJsonLines<T>(file: string): T[] {
  return readText(file)
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as T);
}

function toJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
