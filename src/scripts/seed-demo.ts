import { seedDemoData } from '../seed/demo/seed-demo-data';
import { runSeedCommand } from '../seed/support/run-seed-command';
import { SeedScope } from '../seed/support/seed-environment';

void runSeedCommand(SeedScope.DEMO, seedDemoData);
