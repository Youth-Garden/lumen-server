import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import type { Cache } from 'cache-manager';
import { USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { userProfileCacheKey } from '../queries/get-me.query';
import { TimeZoneResponseDto } from '../responses/time-zone.response.dto';
import { UpdateTimeZoneCommand } from './update-time-zone.command';

@CommandHandler(UpdateTimeZoneCommand)
export class UpdateTimeZoneHandler implements ICommandHandler<
  UpdateTimeZoneCommand,
  TimeZoneResponseDto
> {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  async execute({
    userId,
    timeZone,
    mode,
  }: UpdateTimeZoneCommand): Promise<TimeZoneResponseDto> {
    await this.userRepository.updateTimeZone(userId, timeZone, mode);
    await this.cacheManager.del(userProfileCacheKey(userId));
    return { timeZone, mode };
  }
}
