import * as fs from 'node:fs';
import * as readline from 'node:readline';
import { createGunzip } from 'node:zlib';
import { readText } from '../seed/dataset/dataset-files';
import { termKey } from '../seed/dataset/ngsl';
import { DATASET_FILES } from '../seed/dataset/paths';
import { parseCuratedSenses } from '../seed/dataset/senses';
import { RawEntry, reduceEntry } from '../seed/dataset/wiktionary';

// Skips the full JSON parse for entries outside the word lists.
const HEAD =
  /"word": ("(?:[^"\\]|\\.)*"), "lang": "English", "lang_code": "en"/;

async function main(archive: string | undefined): Promise<void> {
  if (!archive) {
    throw new Error('Usage: dataset-snapshot-wiktionary.ts <extract.jsonl.gz>');
  }
  const terms = parseCuratedSenses(readText(DATASET_FILES.senses));
  const lines = readline.createInterface({
    input: fs.createReadStream(archive).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  const kept: string[] = [];
  for await (const line of lines) {
    const head = HEAD.exec(line);
    if (!head || !terms.has(termKey(JSON.parse(head[1]) as string))) continue;
    kept.push(JSON.stringify(reduceEntry(JSON.parse(line) as RawEntry)));
  }
  fs.writeFileSync(DATASET_FILES.wiktionary, `${kept.join('\n')}\n`);
  console.log(`${kept.length} entries`);
}

main(process.argv[2]).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
