import { Inject, Injectable } from '@nestjs/common';
import { TokenService } from '../../../../shared/application/services';
import type { User } from '../../domain/entities/user.entity';
import { SESSION_REPOSITORY } from '../../domain/repositories/session.repository.interface';
import type { ISessionRepository } from '../../domain/repositories/session.repository.interface';
import { AuthTokensResponseDto } from '../responses/auth-tokens.response.dto';

@Injectable()
export class SignInService {
  constructor(
    @Inject(SESSION_REPOSITORY)
    private readonly sessionRepository: ISessionRepository,
    private readonly tokenService: TokenService,
  ) {}

  async signIn(
    user: User,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<AuthTokensResponseDto> {
    user.assertCanSignIn();

    const refreshToken = this.tokenService.generateRefreshToken(user.id);
    const sessionId = await this.sessionRepository.create(user.id, {
      refreshToken,
      expiresAt: this.tokenService.getRefreshTokenExpiresAt(),
      userAgent,
      ipAddress,
    });
    return new AuthTokensResponseDto(
      this.tokenService.generateAccessToken(user.id, sessionId),
      refreshToken,
      user,
    );
  }
}
