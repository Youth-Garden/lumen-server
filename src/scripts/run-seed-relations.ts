import { runSeedCommand } from '../seed/support/run-seed-command';
import { SeedScope } from '../seed/support/seed-environment';
import { seedWordRelations } from './seed-word-relations';

void runSeedCommand(SeedScope.CONTENT, async (manager) => {
  await seedWordRelations(manager);
});
