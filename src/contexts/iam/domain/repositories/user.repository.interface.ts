import { TimeZoneMode } from '../enums/time-zone-mode.enum';
import { User } from '../entities/user.entity';

export interface IUserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  save(user: User): Promise<User>;
  updateTimeZone(
    userId: string,
    timeZone: string,
    mode: TimeZoneMode,
  ): Promise<void>;
}

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
