import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { IamModule } from './contexts/iam/iam.module';
import { MarketingModule } from './contexts/marketing/marketing.module';
import { MaterialModule } from './contexts/material/material.module';
import { MediaModule } from './contexts/media/media.module';
import { NotificationModule } from './contexts/notification/notification.module';
import { ProgressModule } from './contexts/progress/progress.module';
import { SettingModule } from './contexts/setting/setting.module';
import { VocabularyModule } from './contexts/vocabulary/vocabulary.module';
import {
  appConfig,
  databaseConfig,
  iamConfig,
  infrastructureConfig,
  jwtConfig,
  TypedConfigService,
  validationSchema,
} from './shared/infrastructure/config';
import { SharedCqrsModule } from './shared/application/cqrs/shared-cqrs.module';
import { DatabaseModule } from './shared/infrastructure/database/database.module';
import { KeepAliveService } from './shared/infrastructure/keep-alive/keep-alive.service';
import { JwtAuthGuard } from './shared/presentation/guards/jwt-auth.guard';
import { PermissionsGuard } from './shared/presentation/guards/permissions.guard';
import { RequestContextInterceptor } from './shared/presentation/interceptors/request-context.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        appConfig,
        jwtConfig,
        databaseConfig,
        iamConfig,
        infrastructureConfig,
      ],
      validationSchema,
      validationOptions: {
        abortEarly: false,
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: () => {
        return {
          ttl: 30000,
        };
      },
    }),
    ScheduleModule.forRoot(),
    SharedCqrsModule,
    IamModule,
    VocabularyModule,
    DatabaseModule,
    ProgressModule,
    MaterialModule,
    MarketingModule,
    MediaModule,
    NotificationModule,
    SettingModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    TypedConfigService,
    KeepAliveService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: RequestContextInterceptor,
    },
  ],
  exports: [TypedConfigService],
})
export class AppModule {}
