import { seedBadges } from './seed/content/seed-badges';
import { runSeedCommand } from './seed/support/run-seed-command';
import { SeedScope } from './seed/support/seed-environment';

void runSeedCommand(SeedScope.CONTENT, seedBadges);
