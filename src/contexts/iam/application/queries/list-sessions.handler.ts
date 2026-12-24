import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { SESSION_REPOSITORY } from '../../domain/repositories/session.repository.interface';
import type { ISessionRepository } from '../../domain/repositories/session.repository.interface';
import { SessionResponseDto } from '../responses/session.response.dto';
import { ListSessionsQuery } from './list-sessions.query';

@QueryHandler(ListSessionsQuery)
export class ListSessionsHandler implements IQueryHandler<
  ListSessionsQuery,
  SessionResponseDto[]
> {
  constructor(
    @Inject(SESSION_REPOSITORY)
    private readonly sessionRepository: ISessionRepository,
  ) {}

  async execute(query: ListSessionsQuery): Promise<SessionResponseDto[]> {
    const sessions = await this.sessionRepository.listValid(query.userId);
    return sessions
      .map((session) => ({
        ...session,
        isCurrent: session.id === query.currentSessionId,
      }))
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
  }
}
