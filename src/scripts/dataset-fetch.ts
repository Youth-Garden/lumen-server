import { SOURCE_CACHE_DIR } from '../seed/dataset/paths';
import { fetchSource, loadLockedSources } from '../seed/dataset/sources';

async function main(): Promise<void> {
  for (const source of loadLockedSources()) {
    await fetchSource(source, SOURCE_CACHE_DIR);
    console.log(`ok ${source.file}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
