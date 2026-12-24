import * as fs from 'node:fs';
import { buildDataset } from '../seed/dataset/build-dataset';
import { readInputs, serializeDataset } from '../seed/dataset/dataset-files';
import { DATASET_FILES, SOURCE_CACHE_DIR } from '../seed/dataset/paths';
import { loadLockedSources, SourceReader } from '../seed/dataset/sources';

function main(): void {
  const sources = loadLockedSources();
  const inputs = readInputs(new SourceReader(sources, SOURCE_CACHE_DIR));
  const output = serializeDataset(buildDataset(inputs), sources);
  fs.writeFileSync(DATASET_FILES.words, output.words);
  fs.writeFileSync(DATASET_FILES.folders, output.folders);
  fs.writeFileSync(DATASET_FILES.missing, output.missing);
  fs.writeFileSync(DATASET_FILES.manifest, output.manifest);
  console.log(output.manifest);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
