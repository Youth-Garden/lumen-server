import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import type { Permission } from '../../constants/enums';

export const REQUIRED_PERMISSIONS_KEY = 'requiredPermissions';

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
