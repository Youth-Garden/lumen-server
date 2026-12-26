import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import { assertCanGrant } from '../../domain/access-rules';
import { MAX_ROLES } from '../../domain/constants/iam.constants';
import { AccessEx } from '../../domain/exceptions/access.exception';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { toRoleAuditEntry } from './role-audit-entry';
import { CreateRoleCommand } from './create-role.command';

@CommandHandler(CreateRoleCommand)
export class CreateRoleHandler implements ICommandHandler<
  CreateRoleCommand,
  string
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
  ) {}

  execute({ callerId, content }: CreateRoleCommand): Promise<string> {
    const permission = Permission.ROLE_CREATE;
    return this.accessChanges.run(callerId, permission, async (access) => {
      assertCanGrant(access.caller, content.permissions);
      if ((await access.countRoles()) >= MAX_ROLES) {
        throw new AppException(AccessEx.RoleLimitReached);
      }
      const roleId = await access.insertRole(content);
      await access.audit(toRoleAuditEntry(permission, roleId, null, content));
      return roleId;
    });
  }
}
