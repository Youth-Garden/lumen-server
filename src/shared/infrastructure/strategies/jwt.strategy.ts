import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ACCOUNT_ACCESS_REPOSITORY } from '../../application/ports/account-access.repository';
import type { IAccountAccessRepository } from '../../application/ports/account-access.repository';
import { TokenType } from '../../constants/enums';
import { AppException, CommonEx } from '../../domain/exceptions';
import type { TokenPayload } from '../../domain/interfaces';
import { RequestUser } from '../../types/fastify';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @Inject(ACCOUNT_ACCESS_REPOSITORY)
    private readonly accountAccessRepository: IAccountAccessRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('jwt.secret'),
    });
  }

  async validate(payload: TokenPayload): Promise<RequestUser> {
    if (!payload.sub || !payload.sid || payload.type !== TokenType.ACCESS) {
      throw new AppException(CommonEx.Unauthorized);
    }
    const access = await this.accountAccessRepository.findActive(
      payload.sub,
      payload.sid,
    );
    if (!access) throw new AppException(CommonEx.Unauthorized);

    return {
      userId: payload.sub,
      sessionId: payload.sid,
      isAdmin: access.isAdmin,
      permissions: access.permissions,
    };
  }
}
