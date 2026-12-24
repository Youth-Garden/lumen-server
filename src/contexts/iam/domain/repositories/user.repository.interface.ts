import { TimeZoneMode } from '../enums/time-zone-mode.enum';
import { User } from '../entities/user.entity';

export interface Session {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
  expiresAt: Date;
}

export interface SessionMetadata {
  userId: string;
  email: string;
  expiresAt: Date;
}

export interface IUserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  save(user: User): Promise<User>;
  updateTimeZone(
    userId: string,
    timeZone: string,
    mode: TimeZoneMode,
  ): Promise<void>;
  createSession(
    userId: string,
    refreshToken: string,
    expiresAt: Date,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<void>;
  revokeSession(refreshToken: string): Promise<void>;
  findSessionByRefreshToken(
    refreshToken: string,
  ): Promise<SessionMetadata | null>;
  listSessions(userId: string): Promise<Session[]>;
}

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
