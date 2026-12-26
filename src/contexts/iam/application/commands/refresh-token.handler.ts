import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { TokenService } from '../../../../shared/application/services';
import { AppException } from '../../../../shared/domain/exceptions';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import { SESSION_REPOSITORY } from '../../domain/repositories/session.repository.interface';
import type { ISessionRepository } from '../../domain/repositories/session.repository.interface';
import { USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { AuthTokensResponseDto } from '../responses/auth-tokens.response.dto';
import { RefreshTokenCommand } from './refresh-token.command';

@CommandHandler(RefreshTokenCommand)
export class RefreshTokenHandler implements ICommandHandler<
  RefreshTokenCommand,
  AuthTokensResponseDto
> {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    @Inject(SESSION_REPOSITORY)
    private readonly sessionRepository: ISessionRepository,
    private readonly tokenService: TokenService,
  ) {}

  async execute(command: RefreshTokenCommand): Promise<AuthTokensResponseDto> {
    const session = await this.sessionRepository.findValid(
      command.refreshToken,
    );
    if (!session) throw new AppException(AuthEx.InvalidCredentials);

    const user = await this.userRepository.findById(session.userId);
    if (!user || user.isLocked || user.isDeleted) {
      throw new AppException(AuthEx.InvalidCredentials);
    }

    const refreshToken = this.tokenService.generateRefreshToken(user.id);
    const isRotated = await this.sessionRepository.rotate(
      command.refreshToken,
      {
        refreshToken,
        expiresAt: this.tokenService.getRefreshTokenExpiresAt(),
        userAgent: command.userAgent,
        ipAddress: command.ipAddress,
      },
    );
    if (!isRotated) throw new AppException(AuthEx.InvalidCredentials);

    return new AuthTokensResponseDto(
      this.tokenService.generateAccessToken(user.id, session.id),
      refreshToken,
      user,
    );
  }
}
