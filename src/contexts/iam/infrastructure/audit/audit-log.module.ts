import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AUDIT_LOG_WRITER } from '../../../../shared/application/ports/audit-log.writer';
import { AuditLogEntity } from '../entities/audit-log.entity';
import { AuditLogWriter } from './audit-log.writer';

@Module({
  imports: [TypeOrmModule.forFeature([AuditLogEntity])],
  providers: [{ provide: AUDIT_LOG_WRITER, useClass: AuditLogWriter }],
  exports: [AUDIT_LOG_WRITER],
})
export class AuditLogModule {}
