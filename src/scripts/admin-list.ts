import {
  ADMIN_ENTITIES,
  listAdmins,
} from '../contexts/iam/infrastructure/cli/admin-accounts';
import { runDatabaseCommand } from '../shared/infrastructure/database/run-database-command';

void runDatabaseCommand(ADMIN_ENTITIES, listAdmins);
