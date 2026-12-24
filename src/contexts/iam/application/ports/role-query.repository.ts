import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { ManagedRole } from '../../domain/access-rules';

export interface RoleListItem extends ManagedRole {
  memberCount: number;
  updatedAt: Date;
}

export interface StaffFilter {
  search?: string;
  roleId?: string;
  page: number;
  limit: number;
}

export interface StaffMember {
  userId: string;
  fullName: string | null;
  email: string;
  avatarUrl: string | null;
  isLocked: boolean;
  roles: { id: string; name: I18nString }[];
}

export interface IRoleQueryRepository {
  findRoles(): Promise<RoleListItem[]>;
  findStaff(filter: StaffFilter): Promise<PaginatedResult<StaffMember>>;
}

export const ROLE_QUERY_REPOSITORY = Symbol('ROLE_QUERY_REPOSITORY');
