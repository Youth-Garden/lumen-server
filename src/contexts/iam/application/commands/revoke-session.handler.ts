import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { SessionEx } from '../../domain/exceptions/session.exception';
import { SESSION_REPOSITORY } from '../../domain/repositories/session.repository.interface';
import type { ISessionRepository } from '../../domain/repositories/session.repository.interface';
import { RevokeSessionCommand } from './revoke-session.command';

@CommandHandler(RevokeSessionCommand)
export class RevokeSessionHandler implements ICommandHandler<
  RevokeSessionCommand,
  void
> {
  constructor(
    @Inject(SESSION_REPOSITORY)
    private readonly sessionRepository: ISessionRepository,
  ) {}

  async execute(command: RevokeSessionCommand): Promise<void> {
    if (command.sessionId.toLowerCase() === command.currentSessionId) {
      throw new AppException(SessionEx.Current);
    }
    const isDeleted = await this.sessionRepository.delete(
      command.userId,
      command.sessionId,
    );
    if (!isDeleted) throw new AppException(SessionEx.NotFound);
  }
}
