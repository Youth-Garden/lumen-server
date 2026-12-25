import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { findManagedAccount } from './find-managed-account';
import { RevokeAccountSessionsCommand } from './revoke-account-sessions.command';

@CommandHandler(RevokeAccountSessionsCommand)
export class RevokeAccountSessionsHandler implements ICommandHandler<
  RevokeAccountSessionsCommand,
  void
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
  ) {}

  execute({ callerId, userId }: RevokeAccountSessionsCommand): Promise<void> {
    const permission = Permission.USER_REVOKE_SESSIONS;
    return this.accessChanges.run(callerId, permission, async (access) => {
      await findManagedAccount(access, userId);
      const endedSessions = await access.endSessions(userId);
      if (endedSessions === 0) return;

      await access.audit({
        action: permission,
        targetType: AuditTargetType.USER,
        targetId: userId,
        before: null,
        after: { endedSessions },
      });
    });
  }
}
