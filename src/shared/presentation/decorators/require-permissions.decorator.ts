import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import type { Permission } from '../../constants/enums';

export const REQUIRED_PERMISSIONS_KEY = 'requiredPermissions';
export const REQUIRED_ANY_PERMISSIONS_KEY = 'requiredAnyPermissions';

/** Opens a route to people who hold all the listed permissions. */
export const RequirePermissions = (
  ...permissions: [Permission, ...Permission[]]
) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions),
    ApiForbiddenResponse({
      description: `Requires ${permissions.join(', ')}.`,
    }),
  );

/** Opens a route to people who hold any one of the listed permissions. */
export const RequireAnyPermission = (
  ...permissions: [Permission, ...Permission[]]
) =>
  applyDecorators(
    SetMetadata(REQUIRED_ANY_PERMISSIONS_KEY, permissions),
    ApiForbiddenResponse({
      description: `Requires one of ${permissions.join(', ')}.`,
    }),
  );
