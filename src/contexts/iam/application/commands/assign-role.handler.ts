import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import { assertCanAssign, assertNotSelf } from '../../domain/access-rules';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import { AccessEx } from '../../domain/exceptions/access.exception';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { toAssignmentSnapshot } from './role-audit-entry';
import { AssignRoleCommand } from './assign-role.command';

@CommandHandler(AssignRoleCommand)
export class AssignRoleHandler implements ICommandHandler<
  AssignRoleCommand,
  void
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
  ) {}

  execute({ callerId, email, roleId }: AssignRoleCommand): Promise<void> {
    const permission = Permission.ROLE_ASSIGN;
    return this.accessChanges.run(callerId, permission, async (access) => {
      const account = await access.findAccount(email);
      if (!account) throw new AppException(AuthEx.UserNotFound);
      assertNotSelf(access.caller, account.id);
      const role = await access.findRole(roleId);
      if (!role) throw new AppException(AccessEx.RoleNotFound);
      assertCanAssign(access.caller, role);
      if (account.isLocked) throw new AppException(AccessEx.UserLocked);
      if (!(await access.assignRole(account.id, roleId))) return;

      await access.audit({
        action: permission,
        targetType: AuditTargetType.USER,
        targetId: account.id,
        before: null,
        after: toAssignmentSnapshot(role),
      });
    });
  }
}
