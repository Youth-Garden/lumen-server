import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import type { Cache } from 'cache-manager';
import { USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { userProfileCacheKey } from '../queries/get-me.query';
import { UpdateLanguageCommand } from './update-language.command';

@CommandHandler(UpdateLanguageCommand)
export class UpdateLanguageHandler implements ICommandHandler<
  UpdateLanguageCommand,
  void
> {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  async execute({ userId, language }: UpdateLanguageCommand): Promise<void> {
    await this.userRepository.updateLanguage(userId, language);
    await this.cacheManager.del(userProfileCacheKey(userId));
  }
}
