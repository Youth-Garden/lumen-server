import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import { AccessEx } from '../../domain/exceptions/access.exception';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { findManagedAccount } from './find-managed-account';
import { LockAccountCommand } from './lock-account.command';

@CommandHandler(LockAccountCommand)
export class LockAccountHandler implements ICommandHandler<
  LockAccountCommand,
  void
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
  ) {}

  execute({ callerId, userId, reason }: LockAccountCommand): Promise<void> {
    const permission = Permission.USER_LOCK;
    return this.accessChanges.run(callerId, permission, async (access) => {
      if (userId === callerId) throw new AppException(AccessEx.SelfLock);
      const account = await findManagedAccount(access, userId);
      if (account.isLocked) return;

      await access.updateAccount(userId, {
        lockedAt: new Date(),
        lockedReason: reason,
      });
      await access.endSessions(userId);
      await access.audit({
        action: permission,
        targetType: AuditTargetType.USER,
        targetId: userId,
        before: { isLocked: false, lockedReason: null },
        after: { isLocked: true, lockedReason: reason },
      });
    });
  }
}
