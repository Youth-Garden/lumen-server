import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { UpdateProfileCommand } from './update-profile.command';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import type { Cache } from 'cache-manager';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import { userProfileCacheKey } from '../queries/get-me.query';
import { UserResponseDto } from '../responses/user.response.dto';
import { AppException } from '../../../../shared/domain/exceptions';
import { StoredFileRemover } from '../../../../shared/infrastructure/storage/stored-file-remover';
import { AuthEx } from '../../domain/exceptions/auth.exception';

@CommandHandler(UpdateProfileCommand)
export class UpdateProfileHandler implements ICommandHandler<
  UpdateProfileCommand,
  UserResponseDto
> {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly storedFileRemover: StoredFileRemover,
  ) {}

  async execute(command: UpdateProfileCommand): Promise<UserResponseDto> {
    const { userId, fullName, avatarUrl, phone } = command;
    const updated = await this.userRepository.update(userId, (user) =>
      user.updateProfile(fullName, avatarUrl, phone),
    );
    if (!updated) throw new AppException(AuthEx.UserNotFound);

    await this.cacheManager.del(userProfileCacheKey(userId));
    if (updated.result) await this.storedFileRemover.remove(updated.result);

    return new UserResponseDto(updated.user);
  }
}
