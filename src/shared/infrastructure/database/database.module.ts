import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BaseEntityListener } from './base.listener';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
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
