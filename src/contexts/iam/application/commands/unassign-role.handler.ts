import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { assertCanAssign, assertNotSelf } from '../../domain/access-rules';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { toAssignmentSnapshot } from './role-audit-entry';
import { UnassignRoleCommand } from './unassign-role.command';

@CommandHandler(UnassignRoleCommand)
export class UnassignRoleHandler implements ICommandHandler<
  UnassignRoleCommand,
  void
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
  ) {}

  execute({ callerId, userId, roleId }: UnassignRoleCommand): Promise<void> {
    return this.accessChanges.run(
      callerId,
      Permission.ROLE_ASSIGN,
      async (access) => {
        assertNotSelf(access.caller, userId);
        const role = await access.findRole(roleId);
        if (!role) return;
        assertCanAssign(access.caller, role);
        if (!(await access.unassignRole(userId, roleId))) return;

        await access.audit({
          action: 'role.unassign',
          targetType: AuditTargetType.USER,
          targetId: userId,
          before: toAssignmentSnapshot(role),
          after: null,
        });
      },
    );
  }
}
