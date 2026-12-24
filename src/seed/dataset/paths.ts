import * as path from 'node:path';

export const DATASET_DIR = __dirname;
export const SOURCE_CACHE_DIR = path.join(
  process.cwd(),
  '.temp',
  'dataset-sources',
);

export const DATASET_FILES = {
  lock: path.join(DATASET_DIR, 'sources', 'sources.lock.json'),
  senses: path.join(DATASET_DIR, 'curated', 'senses.tsv'),
  examples: path.join(DATASET_DIR, 'curated', 'examples.tsv'),
  topicOverrides: path.join(DATASET_DIR, 'curated', 'topic-overrides.tsv'),
  images: path.join(DATASET_DIR, 'curated', 'images.tsv'),
  pronunciation: path.join(DATASET_DIR, 'curated', 'pronunciation.json'),
  wiktionary: path.join(DATASET_DIR, 'snapshots', 'wiktionary-en.jsonl'),
  tatoeba: path.join(DATASET_DIR, 'snapshots', 'tatoeba.jsonl'),
  words: path.join(DATASET_DIR, 'output', 'words.jsonl'),
  folders: path.join(DATASET_DIR, 'output', 'folders.json'),
  missing: path.join(DATASET_DIR, 'output', 'missing.json'),
  manifest: path.join(DATASET_DIR, 'output', 'manifest.json'),
} as const;
