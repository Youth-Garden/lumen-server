import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { TokenType } from '../../constants/enums';
import { AppException, CommonEx } from '../../domain/exceptions';
import type { TokenPayload } from '../../domain/interfaces';
import { RequestUser } from '../../types/fastify';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('jwt.secret'),
    });
  }

  validate(payload: TokenPayload & { role: string }): RequestUser {
    if (!payload.sub || payload.type !== TokenType.ACCESS) {
      throw new AppException(CommonEx.Unauthorized);
    }
    return { userId: payload.sub, role: payload.role };
  }
}
