import { resetDatabase } from '../seed/reset/reset-database';
import { runSeedCommand } from '../seed/support/run-seed-command';
import { SeedScope } from '../seed/support/seed-environment';

void runSeedCommand(SeedScope.RESET, resetDatabase);
