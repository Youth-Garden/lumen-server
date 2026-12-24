import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import {
  AuditTargetType,
  type AuditEntry,
  type IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import { AuditActorType } from '../../../../shared/constants/enums';
import { RequestContext } from '../../../../shared/infrastructure/database/request-context';
import { findAuditChanges } from '../../domain/audit-changes';
import { AuditLogEntity } from '../entities/audit-log.entity';

const MAX_LABEL_LENGTH = 255;

@Injectable()
export class AuditLogWriter implements IAuditLogWriter {
  async write(manager: EntityManager, ...entries: AuditEntry[]): Promise<void> {
    const actorId = RequestContext.getUserId() ?? null;
    const actorType = actorId ? AuditActorType.USER : AuditActorType.SYSTEM;

    const rows = entries.flatMap((entry) => {
      const changes = findAuditChanges(entry.before, entry.after);
      if (!changes) return [];
      const label =
        entry.targetType === AuditTargetType.USER ? null : entry.targetLabel;
      return manager.create(AuditLogEntity, {
        ...changes,
        actorType,
        actorId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        targetLabel: label?.slice(0, MAX_LABEL_LENGTH) ?? null,
        batchId: entry.batchId ?? null,
      });
    });
    if (rows.length > 0) await manager.save(rows, { chunk: 500 });
  }
}
