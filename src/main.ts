import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureHttpApp } from './http-app';
import { AppLogger } from './shared/infrastructure/logging/app-logger';
import { describeError } from './shared/infrastructure/logging/describe-error';
import { parseQueryString } from './shared/presentation/query-string';
import { requestIdOptions } from './shared/presentation/request-id';
import { TypedConfigService } from './shared/infrastructure/config/typed-config.service';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      ...requestIdOptions,
      querystringParser: parseQueryString,
    }),
    { logger: new AppLogger() },
  );

  await configureHttpApp(app);

  const config = new DocumentBuilder()
    .setTitle('Lumen Server API')
    .setDescription('Vocabulary Learning API documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(app.get(TypedConfigService).app.port, '0.0.0.0');
}
bootstrap().catch((error: unknown) => {
  console.error(describeError(error));
  process.exit(1);
});
