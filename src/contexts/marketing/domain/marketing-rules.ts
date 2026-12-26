import { invalidField } from '../../../shared/domain/exceptions';
import {
  Locale,
  type I18nString,
} from '../../../shared/domain/types/translation.type';

const SMALL_AUDIENCE_MIN = 1;
const SMALL_AUDIENCE_MAX = 4;
const MAX_PATH_LENGTH = 255;
const MIN_SCHEDULE_LEAD_MS = 60_000;
const MAX_SCHEDULE_LEAD_MS = 90 * 24 * 60 * 60 * 1000;

export interface MaskedMarketingCount {
  value: number | null;
  isSmall: boolean;
}

export function maskMarketingCount(count: number): MaskedMarketingCount {
  if (count >= SMALL_AUDIENCE_MIN && count <= SMALL_AUDIENCE_MAX) {
    return { value: null, isSmall: true };
  }
  return { value: count, isSmall: false };
}

export function isValidLearnerPath(path: string): boolean {
  if (path.length === 0 || path.length > MAX_PATH_LENGTH) return false;
  if (!path.startsWith('/')) return false;
  if (path.startsWith('//')) return false;
  if (path.includes('\\') || path.includes(':')) return false;
  if (/[\r\n\0]/.test(path)) return false;
  return true;
}

export function assertValidLearnerPath(path: string, field: string): string {
  const trimmed = path.trim();
  if (!isValidLearnerPath(trimmed)) {
    throw invalidField(
      'must be an internal learner path starting with /',
      field,
    );
  }
  return trimmed;
}

export function assertDateRange(startsAt: Date, endsAt: Date): void {
  if (Number.isNaN(startsAt.getTime())) {
    throw invalidField('must be a valid date', 'startsAt');
  }
  if (Number.isNaN(endsAt.getTime())) {
    throw invalidField('must be a valid date', 'endsAt');
  }
  if (endsAt.getTime() <= startsAt.getTime()) {
    throw invalidField('must be after startsAt', 'endsAt');
  }
}

export function assertValidScheduleTime(
  scheduledAt: Date,
  now: Date = new Date(),
): void {
  if (Number.isNaN(scheduledAt.getTime())) {
    throw invalidField('must be a valid date', 'scheduledAt');
  }
  const leadMs = scheduledAt.getTime() - now.getTime();
  if (leadMs < MIN_SCHEDULE_LEAD_MS || leadMs > MAX_SCHEDULE_LEAD_MS) {
    throw invalidField(
      'must be between 1 minute and 90 days ahead',
      'scheduledAt',
    );
  }
}

export function assertBilingualText(
  value: { en?: string; vi?: string },
  field: string,
  maxLength: number,
): I18nString {
  const en = typeof value.en === 'string' ? value.en.trim() : '';
  const vi = typeof value.vi === 'string' ? value.vi.trim() : '';
  if (en.length === 0 || en.length > maxLength) {
    throw invalidField(`must be 1 to ${maxLength} characters`, `${field}.en`);
  }
  if (vi.length === 0 || vi.length > maxLength) {
    throw invalidField(`must be 1 to ${maxLength} characters`, `${field}.vi`);
  }
  return { [Locale.EN]: en, [Locale.VI]: vi };
}
