import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  AUDIT_LOG_WRITER,
  AuditTargetType,
  type IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import {
  APP_SETTING_KEYS,
  AppSettingKey,
} from '../../domain/enums/app-setting-key.enum';
import {
  type AppSettingValue,
  DEFAULT_PUBLIC_SETTINGS,
  defaultValueForSetting,
} from '../../domain/setting-rules';
import type { IAppSettingRepository } from '../../application/ports/app-setting.repository';
import {
  AdminSettingResponseDto,
  PublicSettingsResponseDto,
} from '../../application/responses/setting.response.dto';
import { AppSettingEntity } from '../entities/app-setting.entity';

@Injectable()
export class AppSettingRepository implements IAppSettingRepository {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(AppSettingEntity)
    private readonly repository: Repository<AppSettingEntity>,
    @Inject(AUDIT_LOG_WRITER)
    private readonly auditLogWriter: IAuditLogWriter,
  ) {}

  async listAll(): Promise<AdminSettingResponseDto[]> {
    const rows = await this.repository.find();
    const byKey = new Map(rows.map((row) => [row.key, row]));

    return APP_SETTING_KEYS.map((key) => {
      const row = byKey.get(key);
      return {
        key,
        value: row ? row.value : defaultValueForSetting(key),
        updatedAt: row ? row.updatedAt : null,
      };
    });
  }

  async getPublicSettings(): Promise<PublicSettingsResponseDto> {
    const rows = await this.repository.find();
    const byKey = new Map(rows.map((row) => [row.key, row.value]));

    const registrationOpen = byKey.get(AppSettingKey.REGISTRATION_OPEN);
    const supportEmail = byKey.get(AppSettingKey.SUPPORT_EMAIL);
    const maintenanceNotice = byKey.get(AppSettingKey.MAINTENANCE_NOTICE);

    return {
      registrationOpen:
        typeof registrationOpen === 'boolean'
          ? registrationOpen
          : DEFAULT_PUBLIC_SETTINGS.registrationOpen,
      supportEmail:
        typeof supportEmail === 'string'
          ? supportEmail
          : DEFAULT_PUBLIC_SETTINGS.supportEmail,
      maintenanceNotice:
        maintenanceNotice && typeof maintenanceNotice === 'object'
          ? maintenanceNotice
          : DEFAULT_PUBLIC_SETTINGS.maintenanceNotice,
    };
  }

  async isRegistrationOpen(): Promise<boolean> {
    const row = await this.repository.findOne({
      where: { key: AppSettingKey.REGISTRATION_OPEN },
    });
    if (!row || typeof row.value !== 'boolean') {
      return DEFAULT_PUBLIC_SETTINGS.registrationOpen;
    }
    return row.value;
  }

  async update(
    callerId: string,
    key: AppSettingKey,
    value: AppSettingValue,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(AppSettingEntity);
      const existing = await repo.findOne({ where: { key } });
      const previousValue = existing
        ? existing.value
        : defaultValueForSetting(key);

      await repo.save({
        key,
        value,
        updatedAt: new Date(),
        updatedBy: callerId,
      });

      await this.auditLogWriter.write(manager, {
        action: Permission.SETTING_UPDATE,
        targetType: AuditTargetType.SETTING,
        targetId: key,
        targetLabel: key,
        before: { value: previousValue },
        after: { value },
      });
    });
  }
}
