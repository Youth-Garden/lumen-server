import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { Observable } from 'rxjs';
import { RequestContext } from '../../infrastructure/database/request-context';

@Injectable()
export class RequestContextInterceptor implements NestInterceptor {
  intercept(
    context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    const { user } = context.switchToHttp().getRequest<FastifyRequest>();

    return new Observable((subscriber) =>
      RequestContext.run({ userId: user?.userId }, () =>
        next.handle().subscribe(subscriber),
      ),
    );
  }
}
