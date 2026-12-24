import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import { assertCanGrant, assertNotProtected } from '../../domain/access-rules';
import { AccessEx } from '../../domain/exceptions/access.exception';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { toRoleAuditEntry } from './role-audit-entry';
import { DeleteRoleCommand } from './delete-role.command';

@CommandHandler(DeleteRoleCommand)
export class DeleteRoleHandler implements ICommandHandler<
  DeleteRoleCommand,
  void
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
  ) {}

  execute({ callerId, roleId }: DeleteRoleCommand): Promise<void> {
    const permission = Permission.ROLE_DELETE;
    return this.accessChanges.run(callerId, permission, async (access) => {
      const role = await access.findRole(roleId);
      if (!role) throw new AppException(AccessEx.RoleNotFound);
      assertNotProtected(role);
      assertCanGrant(access.caller, role.permissions);
      if (await access.isRoleAssigned(roleId)) {
        throw new AppException(AccessEx.RoleInUse);
      }

      await access.deleteRole(roleId);
      await access.audit(toRoleAuditEntry(permission, roleId, role, null));
    });
  }
}
