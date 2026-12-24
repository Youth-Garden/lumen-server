export interface Session {
  id: string;
  userAgent: string | null;
  signedInAt: Date;
  lastUsedAt: Date;
}

export interface SessionUse {
  refreshToken: string;
  expiresAt: Date;
  userAgent?: string;
  ipAddress?: string;
}

export interface ISessionRepository {
  /** Returns the id of the new session. */
  create(userId: string, use: SessionUse): Promise<string>;
  findValid(
    refreshToken: string,
  ): Promise<{ id: string; userId: string } | null>;
  /** Returns false when the old token was used, revoked or expired meanwhile. */
  rotate(oldRefreshToken: string, use: SessionUse): Promise<boolean>;
  listValid(userId: string): Promise<Session[]>;
  deleteByRefreshToken(refreshToken: string): Promise<void>;
  /** Returns false when the person has no such session. */
  delete(userId: string, sessionId: string): Promise<boolean>;
  deleteAllExcept(userId: string, sessionId: string): Promise<void>;
  deleteExpired(): Promise<number>;
}

export const SESSION_REPOSITORY = Symbol('SESSION_REPOSITORY');
