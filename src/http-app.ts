/* eslint-disable @typescript-eslint/no-explicit-any */
import fastifyCookie from '@fastify/cookie';
import fastifyMultipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { ClassSerializerInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { mkdir } from 'fs/promises';
import * as path from 'path';
import { TypedConfigService } from './shared/infrastructure/config/typed-config.service';
import { LOCAL_MEDIA_PATH } from './shared/infrastructure/storage/local-file-storage';
import { limitBodyDepth } from './shared/presentation/body-depth';
import { ExceptionsFilter } from './shared/presentation/filters/exception.filter';
import { ResponseWrapperInterceptor } from './shared/presentation/interceptors/response-wrapper.interceptor';
import {
  addRequestId,
  REQUEST_ID_HEADER,
} from './shared/presentation/request-id';
import { createValidationPipe } from './shared/presentation/pipes/validation.pipe';

export async function configureHttpApp(
  app: NestFastifyApplication,
): Promise<void> {
  app.setGlobalPrefix('api');
  addRequestId(app);
  limitBodyDepth(app);

  const configService = app.get(TypedConfigService);
  const cookieSecret = configService.app.cookieSecret;

  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  await app.register(fastifyCookie as any, {
    secret: cookieSecret,
  });

  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  await app.register(fastifyStatic as any, {
    root: path.join(process.cwd(), 'public'),
    prefix: '/audio/',
  });

  const { storage, directory } = configService.infrastructure.media;
  if (storage === 'local') {
    const root = path.resolve(directory);
    await mkdir(root, { recursive: true });
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    await app.register(fastifyStatic as any, {
      root,
      prefix: LOCAL_MEDIA_PATH,
      decorateReply: false,
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  await app.register(fastifyMultipart as any);

  app.enableCors({
    origin: true,
    credentials: true,
    exposedHeaders: [REQUEST_ID_HEADER],
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Api-Language',
      'x-refresh-token',
      'Origin',
      'Accept',
      'sec-ch-ua',
      'sec-ch-ua-mobile',
      'sec-ch-ua-platform',
    ],
  });

  app.useGlobalInterceptors(
    new ResponseWrapperInterceptor(),
    new ClassSerializerInterceptor(app.get(Reflector)),
  );
  app.useGlobalFilters(new ExceptionsFilter());
  app.useGlobalPipes(createValidationPipe());
}
