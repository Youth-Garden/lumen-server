import type { Permission } from '../../constants/enums';
import type { I18nString } from '../../domain/types/translation.type';

export interface AccountAccess {
  isAdmin: boolean;
  roles: { id: string; name: I18nString }[];
  permissions: Permission[];
}

export interface IAccountAccessRepository {
  /** Returns null when the account is missing, locked or deleted, or the session ended. */
  findActive(userId: string, sessionId: string): Promise<AccountAccess | null>;
}

export const ACCOUNT_ACCESS_REPOSITORY = Symbol('ACCOUNT_ACCESS_REPOSITORY');
