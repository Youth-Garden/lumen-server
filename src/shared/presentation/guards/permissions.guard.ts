import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import type { Permission } from '../../constants/enums';
import { AppException, CommonEx } from '../../domain/exceptions';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  REQUIRED_ANY_PERMISSIONS_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from '../decorators/require-permissions.decorator';
import { IS_SIGNED_IN_KEY } from '../decorators/signed-in.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    if (
      this.reflector.get<boolean | undefined>(IS_PUBLIC_KEY, handler) ||
      this.reflector.get<boolean | undefined>(IS_SIGNED_IN_KEY, handler)
    ) {
      return true;
    }

    const endpoint = `${context.getClass().name}.${handler.name}`;
    const required = this.reflector.get<Permission[] | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      handler,
    );
    const requiredAny = this.reflector.get<Permission[] | undefined>(
      REQUIRED_ANY_PERMISSIONS_KEY,
      handler,
    );
    if (!required && !requiredAny) {
      this.logger.error(`${endpoint} has no access declaration`);
      throw new AppException(CommonEx.Forbidden);
    }

    const { user } = context.switchToHttp().getRequest<FastifyRequest>();
    if (required) {
      const missing = required.filter(
        (permission) => !user?.permissions.includes(permission),
      );
      if (missing.length > 0) {
        this.logger.warn(
          `User ${user?.userId} was refused at ${endpoint}: missing ${missing.join(', ')}`,
        );
        throw new AppException(CommonEx.Forbidden);
      }
    }
    if (
      requiredAny &&
      !requiredAny.some((permission) => user?.permissions.includes(permission))
    ) {
      this.logger.warn(
        `User ${user?.userId} was refused at ${endpoint}: missing one of ${requiredAny.join(', ')}`,
      );
      throw new AppException(CommonEx.Forbidden);
    }
    return true;
  }
}
