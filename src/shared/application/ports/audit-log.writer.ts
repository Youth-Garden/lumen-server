import type { EntityManager } from 'typeorm';

export enum AuditTargetType {
  WORD = 'WORD',
  FOLDER = 'FOLDER',
  TOPIC = 'TOPIC',
  ROLE = 'ROLE',
  USER = 'USER',
  MEDIA = 'MEDIA',
  MATERIAL = 'MATERIAL',
  SETTING = 'SETTING',
  CAMPAIGN = 'CAMPAIGN',
  BANNER = 'BANNER',
  BROADCAST = 'BROADCAST',
}

/** Only fields chosen for the log. Never email, phone, name, picture or IP. */
export type AuditSnapshot = Record<string, unknown>;

export interface AuditEntry {
  action: string;
  targetType: AuditTargetType;
  targetId: string;
  /** Left out of the log when the target is a person. */
  targetLabel?: string;
  /** Null when the target is created. */
  before: AuditSnapshot | null;
  /** Null when the target is deleted. */
  after: AuditSnapshot | null;
  /** Shared by all entries of one bulk action. */
  batchId?: string;
}

export interface IAuditLogWriter {
  /**
   * Writes in the transaction of `manager`, on behalf of the person who sent
   * the request. Keeps the fields that differ and skips an entry without any.
   */
  write(manager: EntityManager, ...entries: AuditEntry[]): Promise<void>;
}

export const AUDIT_LOG_WRITER = Symbol('AUDIT_LOG_WRITER');
