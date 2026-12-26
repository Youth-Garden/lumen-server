import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { isDeepStrictEqual } from 'util';
import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import {
  assertCanGrant,
  assertNotOwnRole,
  assertNotProtected,
  type RoleContent,
} from '../../domain/access-rules';
import { AccessEx } from '../../domain/exceptions/access.exception';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { toRoleAuditEntry } from './role-audit-entry';
import { UpdateRoleCommand } from './update-role.command';

@CommandHandler(UpdateRoleCommand)
export class UpdateRoleHandler implements ICommandHandler<
  UpdateRoleCommand,
  void
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
  ) {}

  execute({
    callerId,
    roleId,
    version,
    content,
  }: UpdateRoleCommand): Promise<void> {
    const permission = Permission.ROLE_UPDATE;
    return this.accessChanges.run(callerId, permission, async (access) => {
      const role = await access.findRole(roleId);
      if (!role) throw new AppException(AccessEx.RoleNotFound);
      assertNotProtected(role);
      assertNotOwnRole(access.caller, role);
      assertCanGrant(access.caller, role.permissions);
      assertCanGrant(access.caller, content.permissions);
      if (role.version !== version) {
        throw new AppException(AccessEx.RoleVersionConflict);
      }
      if (isSameContent(role, content)) return;

      await access.updateRole(roleId, content);
      await access.audit(toRoleAuditEntry(permission, roleId, role, content));
    });
  }
}

function isSameContent(a: RoleContent, b: RoleContent): boolean {
  return (
    isDeepStrictEqual(a.name, b.name) &&
    isDeepStrictEqual(a.description, b.description) &&
    isDeepStrictEqual(a.permissions, b.permissions)
  );
}
