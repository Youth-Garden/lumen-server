import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { findManagedAccount } from './find-managed-account';
import { UnlockAccountCommand } from './unlock-account.command';

@CommandHandler(UnlockAccountCommand)
export class UnlockAccountHandler implements ICommandHandler<
  UnlockAccountCommand,
  void
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
  ) {}

  execute({ callerId, userId }: UnlockAccountCommand): Promise<void> {
    return this.accessChanges.run(
      callerId,
      Permission.USER_LOCK,
      async (access) => {
        const account = await findManagedAccount(access, userId);
        if (!account.isLocked) return;

        await access.updateAccount(userId, {
          lockedAt: null,
          lockedReason: null,
        });
        await access.audit({
          action: 'user.unlock',
          targetType: AuditTargetType.USER,
          targetId: userId,
          before: { isLocked: true, lockedReason: account.lockedReason },
          after: { isLocked: false, lockedReason: null },
        });
      },
    );
  }
}
