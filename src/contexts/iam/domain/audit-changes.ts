import { isDeepStrictEqual } from 'util';
import type { AuditSnapshot } from '../../../shared/application/ports/audit-log.writer';

const MAX_TEXT_LENGTH = 2000;

export interface AuditChanges {
  before: AuditSnapshot | null;
  after: AuditSnapshot | null;
}

/** Keeps the fields that differ. Returns null when nothing changed. */
export function findAuditChanges(
  before: AuditSnapshot | null,
  after: AuditSnapshot | null,
): AuditChanges | null {
  const old = toJson(before);
  const current = toJson(after);
  if (!old || !current) {
    return old || current ? { before: old, after: current } : null;
  }

  const changed = Object.keys({ ...old, ...current }).filter(
    (field) => !isDeepStrictEqual(old[field] ?? null, current[field] ?? null),
  );
  if (changed.length === 0) return null;
  const pick = (snapshot: AuditSnapshot) =>
    Object.fromEntries(
      changed.map((field) => [field, snapshot[field] ?? null]),
    );
  return { before: pick(old), after: pick(current) };
}

function toJson(snapshot: AuditSnapshot | null): AuditSnapshot | null {
  return JSON.parse(
    JSON.stringify(snapshot, (_key, value: unknown) =>
      typeof value === 'string' && value.length > MAX_TEXT_LENGTH
        ? `${value.slice(0, MAX_TEXT_LENGTH)}…`
        : value,
    ),
  ) as AuditSnapshot | null;
}
