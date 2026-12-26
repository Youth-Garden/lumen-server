import {
  CanActivate,
  Controller,
  ExecutionContext,
  Post,
} from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyRequest } from 'fastify';
import { setTimeout as delay } from 'timers/promises';
import { RequestContext } from '../../../infrastructure/database/request-context';
import { RequestContextInterceptor } from '../request-context.interceptor';

class HeaderUserGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const userId = request.headers['x-user'];
    if (typeof userId === 'string') {
      request.user = {
        userId,
        sessionId: 'session-1',
        isAdmin: false,
        permissions: [],
      };
    }
    return true;
  }
}

@Controller()
class ProbeController {
  @Post('probe')
  async probe(): Promise<{ before?: string; after?: string }> {
    const before = RequestContext.getUserId();
    await delay(20);
    return { before, after: RequestContext.getUserId() };
  }
}

describe('RequestContextInterceptor', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProbeController],
      providers: [
        { provide: APP_GUARD, useClass: HeaderUserGuard },
        { provide: APP_INTERCEPTOR, useClass: RequestContextInterceptor },
      ],
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
  });

  afterAll(() => app.close());

  const probe = async (user?: string) => {
    const response = await app.inject({
      method: 'POST',
      url: '/probe',
      headers: user ? { 'x-user': user } : {},
      payload: { any: 'body' },
    });
    return response.json<{ before?: string; after?: string }>();
  };

  it('should keep the user of each concurrent request', async () => {
    const users = Array.from({ length: 10 }, (_, index) => `user-${index}`);

    const results = await Promise.all(users.map((user) => probe(user)));

    expect(results).toEqual(
      users.map((user) => ({ before: user, after: user })),
    );
  });

  it('should leave the user empty for anonymous requests', async () => {
    expect(await probe()).toEqual({});
  });

  it('should leave the user empty outside a request', () => {
    expect(RequestContext.getUserId()).toBeUndefined();
  });
});
