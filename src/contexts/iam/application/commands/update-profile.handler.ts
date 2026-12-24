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
import { AuthEx } from '../../domain/exceptions/auth.exception';

@CommandHandler(UpdateProfileCommand)
export class UpdateProfileHandler implements ICommandHandler<
  UpdateProfileCommand,
  UserResponseDto
> {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  async execute(command: UpdateProfileCommand): Promise<UserResponseDto> {
    const user = await this.userRepository.findById(command.userId);

    if (!user) {
      throw new AppException(AuthEx.UserNotFound);
    }

    user.updateProfile(command.fullName, command.avatarUrl, command.phone);
    const updatedUser = await this.userRepository.save(user);
    await this.cacheManager.del(userProfileCacheKey(command.userId));

    return new UserResponseDto(updatedUser);
  }
}
