import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type { AccountStatus } from '../../domain/enums/account-status.enum';
import type { AuthProvider } from '../../domain/enums/auth-provider.enum';

export type AccountSort = 'createdAt' | '-createdAt' | 'fullName' | '-fullName';

export interface AccountFilter {
  search?: string;
  status?: AccountStatus;
  joinedFrom?: Date;
  joinedTo?: Date;
  sort: AccountSort;
  page: number;
  limit: number;
}

export interface AccountSummary {
  id: string;
  fullName: string | null;
  avatarUrl: string | null;
  maskedEmail: string;
  createdAt: Date;
  isLocked: boolean;
  isStaff: boolean;
}

export interface AccountDetail extends AccountSummary {
  authProvider: AuthProvider;
  timeZone: string;
  lockedAt: Date | null;
  lockedReason: string | null;
}

export interface AccountContact {
  email: string;
  phone: string | null;
}

export interface IAccountRepository {
  findPage(filter: AccountFilter): Promise<PaginatedResult<AccountSummary>>;
  findDetail(userId: string): Promise<AccountDetail | null>;
  /** Writes to the audit log that the caller saw the contact details. */
  viewContact(userId: string): Promise<AccountContact | null>;
}

export const ACCOUNT_REPOSITORY = Symbol('ACCOUNT_REPOSITORY');
