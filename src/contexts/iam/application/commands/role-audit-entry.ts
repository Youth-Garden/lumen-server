import {
  AuditTargetType,
  type AuditEntry,
} from '../../../../shared/application/ports/audit-log.writer';
import type { ManagedRole, RoleContent } from '../../domain/access-rules';

export function toRoleAuditEntry(
  action: string,
  roleId: string,
  before: RoleContent | null,
  after: RoleContent | null,
): AuditEntry {
  return {
    action,
    targetType: AuditTargetType.ROLE,
    targetId: roleId,
    targetLabel: (after ?? before)?.name.en,
    before: before && toSnapshot(before),
    after: after && toSnapshot(after),
  };
}

export function toAssignmentSnapshot(role: ManagedRole) {
  return { roleId: role.id, roleName: role.name.en };
}

function toSnapshot({ name, description, permissions }: RoleContent) {
  return { name, description, permissions };
}
