import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BaseEntityListener } from './base.listener';
import { withServerTimeZone } from './postgres-options';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        withServerTimeZone({
          url: config.get<string>('database.url'),
          autoLoadEntities: true,
          synchronize: false,
          subscribers: [BaseEntityListener],
        }),
    }),
  ],
  providers: [BaseEntityListener],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
