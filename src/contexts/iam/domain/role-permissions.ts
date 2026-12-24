import {
  Permission,
  PERMISSION_CATALOG,
} from '../../../shared/constants/enums';
import { SystemRole } from './enums/system-role.enum';

export interface RolePermissions {
  code: string | null;
  permissions: string[];
}

export function includesAdmin(roles: RolePermissions[]): boolean {
  return roles.some(({ code }) => code === (SystemRole.ADMIN as string));
}

/** Catalog order. Stored codes that left the catalog are ignored. */
export function resolvePermissions(roles: RolePermissions[]): Permission[] {
  if (includesAdmin(roles)) return PERMISSION_CATALOG;
  const granted = new Set(roles.flatMap(({ permissions }) => permissions));
  return PERMISSION_CATALOG.filter((permission) => granted.has(permission));
}
