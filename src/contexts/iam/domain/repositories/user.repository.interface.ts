import { Locale } from '../../../../shared/domain/types/translation.type';
import { TimeZoneMode } from '../enums/time-zone-mode.enum';
import { User } from '../entities/user.entity';

export interface IUserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  save(user: User): Promise<User>;
  /**
   * Applies a change while nothing else can change the account. Returns null
   * when there is no such account.
   */
  update<T>(
    userId: string,
    change: (user: User) => T,
  ): Promise<{ user: User; result: T } | null>;
  updateTimeZone(
    userId: string,
    timeZone: string,
    mode: TimeZoneMode,
  ): Promise<void>;
  updateLanguage(userId: string, language: Locale): Promise<void>;
}

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
