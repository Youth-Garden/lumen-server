import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { TimeZoneMode } from '../../domain/enums/time-zone-mode.enum';
import { User } from '../../domain/entities/user.entity';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class UserRepository
  extends BaseRepository<UserEntity>
  implements IUserRepository
{
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {
    super(userRepository);
  }

  private mapToDomain(ormEntity: UserEntity): User {
    return User.restore(
      ormEntity.id,
      ormEntity.email,
      ormEntity.authProvider,
      ormEntity.providerId,
      ormEntity.planId,
      ormEntity.createdAt,
      ormEntity.updatedAt,
      ormEntity.fullName,
      ormEntity.avatarUrl,
      ormEntity.phone,
      ormEntity.lockedAt !== null,
      ormEntity.isDeleted(),
      ormEntity.timeZone,
      ormEntity.timeZoneMode,
      ormEntity.avatarStorageKey,
      ormEntity.language,
    );
  }

  async findByEmail(email: string): Promise<User | null> {
    const user = await this.userRepository.findOne({ where: { email } });
    if (!user) return null;
    return this.mapToDomain(user);
  }

  async findById(id: string): Promise<User | null> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) return null;
    return this.mapToDomain(user);
  }

  async save(user: User): Promise<User> {
    await this.userRepository.save(toOrmEntity(user));
    return user;
  }

  async update<T>(
    userId: string,
    change: (user: User) => T,
  ): Promise<{ user: User; result: T } | null> {
    return this.userRepository.manager.transaction(async (manager) => {
      const entity = await manager.findOne(UserEntity, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entity) return null;

      const user = this.mapToDomain(entity);
      const result = change(user);
      await manager.save(toOrmEntity(user));
      return { user, result };
    });
  }

  async updateTimeZone(
    userId: string,
    timeZone: string,
    mode: TimeZoneMode,
  ): Promise<void> {
    await this.userRepository.update(userId, { timeZone, timeZoneMode: mode });
  }

  async updateLanguage(userId: string, language: Locale): Promise<void> {
    await this.userRepository.update(userId, { language });
  }
}

function toOrmEntity(user: User): UserEntity {
  const ormEntity = new UserEntity();
  ormEntity.id = user.id;
  ormEntity.email = user.email;
  ormEntity.authProvider = user.authProvider;
  ormEntity.providerId = user.providerId;
  ormEntity.planId = user.planId;
  ormEntity.createdAt = user.createdAt;
  ormEntity.updatedAt = user.updatedAt;
  ormEntity.fullName = user.fullName;
  ormEntity.avatarUrl = user.avatarUrl;
  ormEntity.avatarStorageKey = user.avatarStorageKey;
  ormEntity.phone = user.phone;
  return ormEntity;
}
