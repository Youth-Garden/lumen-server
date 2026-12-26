import * as fs from 'node:fs';
import * as readline from 'node:readline';
import { readText } from '../seed/dataset/dataset-files';
import { DATASET_FILES } from '../seed/dataset/paths';
import type {
  TatoebaSentence,
  TatoebaSnapshot,
} from '../seed/dataset/sentences';
import { parseTsv } from '../seed/dataset/tsv';

const NO_AUTHOR = '\\N';

async function main(files: string[]): Promise<void> {
  const [english, vietnamese, links] = files;
  if (!links) {
    throw new Error(
      'Usage: dataset-snapshot-tatoeba.ts <eng.tsv> <vie.tsv> <eng-vie_links.tsv>',
    );
  }
  const wanted = new Set(
    parseTsv(readText(DATASET_FILES.examples)).map((row) => row.sentenceId),
  );
  const [sentences, translations, linkRows] = await Promise.all([
    readSentences(english, (id) => wanted.has(id)),
    readSentences(vietnamese, () => true),
    readRows(links, ([id]) => wanted.has(id)),
  ]);
  const missing = [...wanted].filter((id) => !sentences.has(id));
  if (missing.length > 0) {
    throw new Error(`No author or no sentence: ${missing.join(', ')}`);
  }

  const translationsOf = new Map<string, TatoebaSentence[]>();
  for (const [id, translationId] of linkRows) {
    const translation = translations.get(translationId);
    if (!translation) continue;
    translationsOf.set(id, [...(translationsOf.get(id) ?? []), translation]);
  }
  const snapshot = [...sentences.values()]
    .sort(byId)
    .map((sentence): TatoebaSnapshot => {
      const [translation] = (translationsOf.get(sentence.id) ?? []).sort(byId);
      return translation ? { ...sentence, translation } : sentence;
    });
  fs.writeFileSync(
    DATASET_FILES.tatoeba,
    snapshot.map((item) => `${JSON.stringify(item)}\n`).join(''),
  );
  console.log(`${snapshot.length} sentences`);
}

function byId(a: TatoebaSentence, b: TatoebaSentence): number {
  return Number(a.id) - Number(b.id);
}

async function readSentences(
  file: string,
  isWanted: (id: string) => boolean,
): Promise<Map<string, TatoebaSentence>> {
  const rows = await readRows(
    file,
    ([id, , , author]) => isWanted(id) && author !== '' && author !== NO_AUTHOR,
  );
  return new Map(
    rows.map(([id, , text, author]) => [id, { id, text, author }]),
  );
}

async function readRows(
  file: string,
  isWanted: (row: string[]) => boolean,
): Promise<string[][]> {
  const lines = readline.createInterface({
    input: fs.createReadStream(file),
    crlfDelay: Infinity,
  });
  const rows: string[][] = [];
  for await (const line of lines) {
    const row = line.split('\t');
    if (isWanted(row)) rows.push(row);
  }
  return rows;
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
