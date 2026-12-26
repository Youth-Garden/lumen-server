import type { ManagedRole } from '../../domain/access-rules';
import { resolvePermissions } from '../../domain/role-permissions';
import type { RoleEntity } from '../entities/role.entity';

export function toManagedRole(role: RoleEntity): ManagedRole {
  return {
    id: role.id,
    code: role.code,
    name: role.name,
    description: role.description,
    permissions: resolvePermissions([role]),
    version: role.version,
  };
}
