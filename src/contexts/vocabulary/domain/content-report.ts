import {
  Locale,
  type I18nString,
} from '../../../shared/domain/types/translation.type';

export const MAX_DAILY_REPORTS = 20;
export const MAX_REPORT_NOTES = 20;

export enum ContentReportReason {
  MEANING = 'MEANING',
  EXAMPLE = 'EXAMPLE',
  PRONUNCIATION = 'PRONUNCIATION',
  IMAGE = 'IMAGE',
  LEVEL = 'LEVEL',
  OTHER = 'OTHER',
}

export enum ContentReportStatus {
  OPEN = 'OPEN',
  FIXED = 'FIXED',
  REJECTED = 'REJECTED',
}

export enum CloseReportStatus {
  FIXED = ContentReportStatus.FIXED,
  REJECTED = ContentReportStatus.REJECTED,
}

export function buildReportClosedNotification(
  term: string,
  status: CloseReportStatus,
): { title: I18nString; description: I18nString } {
  if (status === CloseReportStatus.FIXED) {
    return {
      title: {
        [Locale.VI]: 'Báo lỗi từ vựng',
        [Locale.EN]: 'Word report update',
      },
      description: {
        [Locale.VI]: `Đã sửa từ “${term}”. Cảm ơn bạn đã báo lỗi.`,
        [Locale.EN]: `“${term}” has been corrected. Thank you for reporting it.`,
      },
    };
  }
  return {
    title: {
      [Locale.VI]: 'Báo lỗi từ vựng',
      [Locale.EN]: 'Word report update',
    },
    description: {
      [Locale.VI]: `Lumen đã xem lại từ “${term}” và giữ nguyên nội dung.`,
      [Locale.EN]: `We checked “${term}” and kept it as it is.`,
    },
  };
}
