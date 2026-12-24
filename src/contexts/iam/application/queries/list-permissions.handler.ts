import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  type Permission,
  PERMISSION_CATALOG,
} from '../../../../shared/constants/enums';
import { PermissionGroupResponseDto } from '../responses/role.response.dto';
import { ListPermissionsQuery } from './list-permissions.query';

@QueryHandler(ListPermissionsQuery)
export class ListPermissionsHandler implements IQueryHandler<
  ListPermissionsQuery,
  PermissionGroupResponseDto[]
> {
  execute(): Promise<PermissionGroupResponseDto[]> {
    const groups = new Map<string, Permission[]>();
    for (const permission of PERMISSION_CATALOG) {
      const [group] = permission.split('.');
      groups.set(group, [...(groups.get(group) ?? []), permission]);
    }
    return Promise.resolve(
      [...groups].map(([group, permissions]) => ({ group, permissions })),
    );
  }
}
