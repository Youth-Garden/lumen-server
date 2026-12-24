import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { LessThanOrEqual, MoreThan, Not, Repository } from 'typeorm';
import type {
  ISessionRepository,
  Session,
  SessionUse,
} from '../../domain/repositories/session.repository.interface';
import { SessionEntity } from '../entities/session.entity';

const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

const toColumns = (use: SessionUse, usedAt: Date) => ({
  refreshTokenHash: hashToken(use.refreshToken),
  expiresAt: use.expiresAt,
  userAgent: use.userAgent ?? null,
  ipAddress: use.ipAddress ?? null,
  lastUsedAt: usedAt,
});

@Injectable()
export class SessionRepository implements ISessionRepository {
  constructor(
    @InjectRepository(SessionEntity)
    private readonly sessionRepository: Repository<SessionEntity>,
  ) {}

  async create(userId: string, use: SessionUse): Promise<string> {
    const now = new Date();
    const session = this.sessionRepository.create({
      userId,
      createdAt: now,
      ...toColumns(use, now),
    });
    await this.sessionRepository.insert(session);
    return session.id;
  }

  async findValid(
    refreshToken: string,
  ): Promise<{ id: string; userId: string } | null> {
    return this.sessionRepository.findOne({
      select: { id: true, userId: true },
      where: {
        refreshTokenHash: hashToken(refreshToken),
        expiresAt: MoreThan(new Date()),
      },
    });
  }

  async rotate(oldRefreshToken: string, use: SessionUse): Promise<boolean> {
    const now = new Date();
    const { affected } = await this.sessionRepository.update(
      {
        refreshTokenHash: hashToken(oldRefreshToken),
        expiresAt: MoreThan(now),
      },
      toColumns(use, now),
    );
    return affected === 1;
  }

  async listValid(userId: string): Promise<Session[]> {
    const sessions = await this.sessionRepository.find({
      where: { userId, expiresAt: MoreThan(new Date()) },
      order: { lastUsedAt: 'DESC', id: 'ASC' },
    });
    return sessions.map(({ id, userAgent, createdAt, lastUsedAt }) => ({
      id,
      userAgent,
      signedInAt: createdAt,
      lastUsedAt,
    }));
  }

  async deleteByRefreshToken(refreshToken: string): Promise<void> {
    await this.sessionRepository.delete({
      refreshTokenHash: hashToken(refreshToken),
    });
  }

  async delete(userId: string, sessionId: string): Promise<boolean> {
    const { affected } = await this.sessionRepository.delete({
      id: sessionId,
      userId,
    });
    return affected === 1;
  }

  async deleteAllExcept(userId: string, sessionId: string): Promise<void> {
    await this.sessionRepository.delete({ userId, id: Not(sessionId) });
  }

  async deleteExpired(): Promise<number> {
    const { affected } = await this.sessionRepository.delete({
      expiresAt: LessThanOrEqual(new Date()),
    });
    return affected ?? 0;
  }
}
