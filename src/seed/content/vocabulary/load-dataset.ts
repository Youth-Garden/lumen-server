import type { DatasetFolder, DatasetWord } from '../../dataset/dataset.types';
import { readJsonLines, readText } from '../../dataset/dataset-files';
import { DATASET_FILES } from '../../dataset/paths';
import { sha256 } from '../../dataset/sources';

interface DatasetManifest {
  version: string;
  files: Record<'words.jsonl' | 'folders.json', string>;
}

export interface SeedDataset {
  version: string;
  checksum: string;
  words: DatasetWord[];
  folders: DatasetFolder[];
}

export function loadDataset(): SeedDataset {
  const manifestText = readText(DATASET_FILES.manifest);
  const { version, files } = JSON.parse(manifestText) as DatasetManifest;
  const foldersText = readText(DATASET_FILES.folders);
  if (
    sha256(readText(DATASET_FILES.words)) !== files['words.jsonl'] ||
    sha256(foldersText) !== files['folders.json']
  ) {
    throw new Error(
      'The data set does not match its manifest. Run "pnpm dataset:build".',
    );
  }
  return {
    version,
    checksum: sha256(manifestText),
    words: readJsonLines<DatasetWord>(DATASET_FILES.words),
    folders: JSON.parse(foldersText) as DatasetFolder[],
  };
}
