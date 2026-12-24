import {
  ADMIN_ENTITIES,
  grantAdmin,
  parseGrantAdminArgs,
} from '../contexts/iam/infrastructure/cli/admin-accounts';
import { runDatabaseCommand } from '../shared/infrastructure/database/run-database-command';

void runDatabaseCommand(ADMIN_ENTITIES, (manager) =>
  grantAdmin(manager, parseGrantAdminArgs(process.argv.slice(2))),
);
