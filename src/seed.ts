import { seedBadges } from './seed/content/seed-badges';
import { seedVocabulary } from './seed/content/vocabulary/seed-vocabulary';
import { runSeedCommand } from './seed/support/run-seed-command';
import { SeedScope } from './seed/support/seed-environment';

void runSeedCommand(SeedScope.CONTENT, async (manager, options) => {
  await seedBadges(manager, options);
  await seedVocabulary(manager, options);
});
