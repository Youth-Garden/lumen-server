import type { ExceptionMap } from '../../../../shared/domain/exceptions/app.exception';

export const AccessEx = {
  RoleNotFound: {
    code: 'IAM_ROLE_NOT_FOUND',
    message: 'Role not found',
    httpStatus: 404,
  },
  RoleProtected: {
    code: 'IAM_ROLE_PROTECTED',
    message: 'The admin role cannot be changed',
    httpStatus: 403,
  },
  PrivilegeExceeded: {
    code: 'IAM_PRIVILEGE_EXCEEDED',
    message: 'This needs permissions that you do not have',
    httpStatus: 403,
  },
  SelfRoleChange: {
    code: 'IAM_SELF_ROLE_CHANGE',
    message: 'You cannot change your own access',
    httpStatus: 403,
  },
  SelfLock: {
    code: 'IAM_SELF_LOCK',
    message: 'You cannot lock your own account',
    httpStatus: 403,
  },
  RoleNameTaken: {
    code: 'IAM_ROLE_NAME_TAKEN',
    message: 'Another role has this name',
    httpStatus: 409,
  },
  RoleLimitReached: {
    code: 'IAM_ROLE_LIMIT_REACHED',
    message: 'There are too many roles',
    httpStatus: 409,
  },
  RoleVersionConflict: {
    code: 'IAM_ROLE_VERSION_CONFLICT',
    message: 'Someone else changed this role',
    httpStatus: 409,
  },
  RoleInUse: {
    code: 'IAM_ROLE_IN_USE',
    message: 'Someone still has this role',
    httpStatus: 409,
  },
  UserLocked: {
    code: 'IAM_USER_LOCKED',
    message: 'This account is locked',
    httpStatus: 409,
  },
  LastAdmin: {
    code: 'IAM_LAST_ADMIN',
    message: 'At least one active admin must remain',
    httpStatus: 409,
  },
  DeletionCodeInvalid: {
    code: 'IAM_DELETION_CODE_INVALID',
    message: 'Invalid or expired deletion code',
    httpStatus: 400,
  },
} satisfies ExceptionMap;
