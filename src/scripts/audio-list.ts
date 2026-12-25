import * as fs from 'node:fs';
import * as path from 'node:path';
import { listAudio } from '../seed/audio/audio-list';
import { loadDataset } from '../seed/content/vocabulary/load-dataset';
import type { DatasetWord } from '../seed/dataset/dataset.types';

const SAMPLE_FLAG = '--sample=';
const LIST_FILE = path.join(process.cwd(), '.temp', 'audio', 'list.json');

// Spread over the whole set, plus every word that is said in two ways.
function takeSample(words: DatasetWord[], size: number): DatasetWord[] {
  const step = Math.ceil(words.length / size);
  return words.filter(
    (word, index) =>
      index % step === 0 || word.senses.some((sense) => sense.pronunciation),
  );
}

function main(): void {
  const { words } = loadDataset();
  const size = process.argv
    .find((argument) => argument.startsWith(SAMPLE_FLAG))
    ?.slice(SAMPLE_FLAG.length);
  const chosen = size ? takeSample(words, Number(size)) : words;
  const items = listAudio(chosen);
  fs.mkdirSync(path.dirname(LIST_FILE), { recursive: true });
  fs.writeFileSync(LIST_FILE, JSON.stringify(items, null, 1));
  console.log(`${chosen.length} words, ${items.length} files: ${LIST_FILE}`);
}

main();
