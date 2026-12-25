import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import type { Cache } from 'cache-manager';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { StoredFileRemover } from '../../../../shared/infrastructure/storage/stored-file-remover';
import { ACCESS_CHANGE_REPOSITORY } from '../ports/access-change.repository';
import type { IAccessChangeRepository } from '../ports/access-change.repository';
import { userProfileCacheKey } from '../queries/get-me.query';
import { findManagedAccount } from './find-managed-account';
import { UpdateAccountCommand } from './update-account.command';

const CHANGED = '[changed]';

@CommandHandler(UpdateAccountCommand)
export class UpdateAccountHandler implements ICommandHandler<
  UpdateAccountCommand,
  void
> {
  constructor(
    @Inject(ACCESS_CHANGE_REPOSITORY)
    private readonly accessChanges: IAccessChangeRepository,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly storedFileRemover: StoredFileRemover,
  ) {}

  async execute({
    callerId,
    userId,
    fullName,
    removeAvatar,
  }: UpdateAccountCommand): Promise<void> {
    const permission = Permission.USER_UPDATE;
    const droppedKey = await this.accessChanges.run(
      callerId,
      permission,
      async (access) => {
        const account = await findManagedAccount(access, userId);
        const isRenamed =
          fullName !== undefined && fullName !== account.fullName;
        const { avatarUrl, avatarStorageKey } = account;
        const losesAvatar =
          removeAvatar && (avatarUrl !== null || avatarStorageKey !== null);
        if (!isRenamed && !losesAvatar) return null;

        await access.updateAccount(userId, {
          ...(isRenamed && { fullName }),
          ...(losesAvatar && { avatarUrl: null, avatarStorageKey: null }),
        });
        await access.audit({
          action: permission,
          targetType: AuditTargetType.USER,
          targetId: userId,
          before: {},
          after: {
            ...(isRenamed && { fullName: CHANGED }),
            ...(losesAvatar && { avatar: CHANGED }),
          },
        });
        return losesAvatar ? avatarStorageKey : null;
      },
    );

    await this.cacheManager.del(userProfileCacheKey(userId));
    if (droppedKey) await this.storedFileRemover.remove(droppedKey);
  }
}
