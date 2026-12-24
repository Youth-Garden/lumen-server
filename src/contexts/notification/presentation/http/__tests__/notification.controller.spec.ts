import { CanActivate, ExecutionContext } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyRequest } from 'fastify';
import { ExceptionsFilter } from '../../../../../shared/presentation/filters/exception.filter';
import { createValidationPipe } from '../../../../../shared/presentation/pipes/validation.pipe';
import { Role } from '../../../../iam/domain/enums/role.enum';
import { NotificationController } from '../notification.controller';

const NOTIFICATION_ID = '7b0f2c1e-3c55-4a7e-9a52-0a8c5d1f7e11';

describe('NotificationController', () => {
  let app: NestFastifyApplication;
  let role = Role.USER;
  const execute = jest.fn().mockResolvedValue(undefined);

  const signedInGuard: CanActivate = {
    canActivate: (context: ExecutionContext) => {
      const request = context.switchToHttp().getRequest<FastifyRequest>();
      request.user = { userId: 'user-1', role };
      return true;
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NotificationController],
      providers: [
        { provide: CommandBus, useValue: { execute } },
        { provide: QueryBus, useValue: { execute } },
        { provide: APP_GUARD, useValue: signedInGuard },
      ],
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalFilters(new ExceptionsFilter());
    app.useGlobalPipes(createValidationPipe());
    await app.init();
  });

  beforeEach(() => execute.mockClear());

  afterAll(() => app.close());

  const createDebug = () =>
    app.inject({
      method: 'POST',
      url: '/notifications/debug',
      payload: { title: 'Title', description: 'Body' },
    });
  const markAsRead = (id: string) =>
    app.inject({ method: 'PATCH', url: `/notifications/${id}/read` });

  it('should refuse debug notifications when the user is not an admin', async () => {
    role = Role.USER;

    const response = await createDebug();

    expect(response.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it('should create a debug notification when the user is an admin', async () => {
    role = Role.ADMIN;

    const response = await createDebug();

    expect(response.statusCode).toBe(201);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('should return 400 when the notification id is not a UUID', async () => {
    const response = await markAsRead('abc');

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(execute).not.toHaveBeenCalled();
  });

  it('should mark a notification as read when the id is a UUID', async () => {
    const response = await markAsRead(NOTIFICATION_ID);

    expect(response.statusCode).toBe(200);
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
