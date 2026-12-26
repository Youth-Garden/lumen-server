import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../iam/infrastructure/audit/audit-log.module';
import { APP_SETTING_REPOSITORY } from './application/ports/app-setting.repository';
import { AppSettingEntity } from './infrastructure/entities/app-setting.entity';
import { AppSettingRepository } from './infrastructure/repositories/app-setting.repository';
import { SettingController } from './presentation/http/setting.controller';

@Global()
@Module({
  imports: [AuditLogModule, TypeOrmModule.forFeature([AppSettingEntity])],
  controllers: [SettingController],
  providers: [
    {
      provide: APP_SETTING_REPOSITORY,
      useClass: AppSettingRepository,
    },
  ],
  exports: [APP_SETTING_REPOSITORY],
})
export class SettingModule {}
