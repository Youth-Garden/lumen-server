import type { AuditEntry } from '../../../../shared/application/ports/audit-log.writer';
import type { Permission } from '../../../../shared/constants/enums';
import type { LockReason } from '../../domain/enums/lock-reason.enum';
import type {
  AccessCaller,
  ManagedAccount,
  ManagedRole,
  RoleContent,
} from '../../domain/access-rules';

export interface AccountChanges {
  fullName?: string;
  avatarUrl?: null;
  avatarStorageKey?: null;
  lockedAt?: Date | null;
  lockedReason?: LockReason | null;
}

/** What can be read and changed while no one else changes access. */
export interface AccessChange {
  caller: AccessCaller;
  findRole(roleId: string): Promise<ManagedRole | null>;
  countRoles(): Promise<number>;
  insertRole(content: RoleContent): Promise<string>;
  updateRole(roleId: string, content: RoleContent): Promise<void>;
  deleteRole(roleId: string): Promise<void>;
  isRoleAssigned(roleId: string): Promise<boolean>;
  findAccount(email: string): Promise<{ id: string; isLocked: boolean } | null>;
  /** Returns false when the person already has the role. */
  assignRole(userId: string, roleId: string): Promise<boolean>;
  /** Returns false when the person does not have the role. */
  unassignRole(userId: string, roleId: string): Promise<boolean>;
  /** Returns null when the account is missing or deleted. */
  findAccountById(userId: string): Promise<ManagedAccount | null>;
  updateAccount(userId: string, changes: AccountChanges): Promise<void>;
  /** Returns how many sessions ended. */
  endSessions(userId: string): Promise<number>;
  audit(entry: AuditEntry): Promise<void>;
}

export interface IAccessChangeRepository {
  /**
   * Runs one change at a time, all or nothing. Refuses it when the caller no
   * longer has the permission, or when no active admin would remain.
   */
  run<T>(
    callerId: string,
    permission: Permission,
    change: (access: AccessChange) => Promise<T>,
  ): Promise<T>;
}

export const ACCESS_CHANGE_REPOSITORY = Symbol('ACCESS_CHANGE_REPOSITORY');
