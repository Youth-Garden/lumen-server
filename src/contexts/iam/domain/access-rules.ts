import type { Permission } from '../../../shared/constants/enums';
import { AppException } from '../../../shared/domain/exceptions';
import type { I18nString } from '../../../shared/domain/types/translation.type';
import { AccessEx } from './exceptions/access.exception';
import { includesAdmin } from './role-permissions';

export interface RoleContent {
  name: I18nString;
  description: I18nString | null;
  permissions: Permission[];
}

export interface ManagedRole extends RoleContent {
  id: string;
  code: string | null;
  version: number;
}

export interface AccessCaller {
  userId: string;
  isAdmin: boolean;
  permissions: Permission[];
  roleIds: string[];
}

export interface ManagedAccount {
  id: string;
  fullName: string | null;
  avatarUrl: string | null;
  avatarStorageKey: string | null;
  isLocked: boolean;
  lockedReason: string | null;
  isStaff: boolean;
}

export function assertCanGrant(
  caller: AccessCaller,
  permissions: Permission[],
): void {
  const isWithin =
    caller.isAdmin ||
    permissions.every((permission) => caller.permissions.includes(permission));
  if (!isWithin) throw new AppException(AccessEx.PrivilegeExceeded);
}

export function assertCanAssign(caller: AccessCaller, role: ManagedRole): void {
  if (includesAdmin([role]) && !caller.isAdmin) {
    throw new AppException(AccessEx.PrivilegeExceeded);
  }
  assertCanGrant(caller, role.permissions);
}

export function assertNotProtected(role: ManagedRole): void {
  if (includesAdmin([role])) throw new AppException(AccessEx.RoleProtected);
}

export function assertNotOwnRole(
  caller: AccessCaller,
  role: ManagedRole,
): void {
  if (!caller.isAdmin && caller.roleIds.includes(role.id)) {
    throw new AppException(AccessEx.SelfRoleChange);
  }
}

export function assertCanManage(
  caller: AccessCaller,
  account: ManagedAccount,
): void {
  if (account.isStaff && !caller.isAdmin) {
    throw new AppException(AccessEx.PrivilegeExceeded);
  }
}

export function assertNotSelf(caller: AccessCaller, userId: string): void {
  if (caller.userId === userId) {
    throw new AppException(AccessEx.SelfRoleChange);
  }
}
