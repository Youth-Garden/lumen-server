import { TranslationStatus } from '../../../shared/constants/enums';
import { AppException, invalidField } from '../../../shared/domain/exceptions';
import {
  Locale,
  type I18nString,
} from '../../../shared/domain/types/translation.type';
import { VocabEx } from './exceptions/vocabulary.exception';

export enum ReviewQueueStatus {
  AI_UNREVIEWED = TranslationStatus.AI_UNREVIEWED,
  AI_REJECTED = TranslationStatus.AI_REJECTED,
}

export enum ReviewDecision {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
  REOPEN = 'REOPEN',
}

export enum ReviewReason {
  WRONG_MEANING = 'WRONG_MEANING',
  UNNATURAL = 'UNNATURAL',
  EXAMPLE_MISMATCH = 'EXAMPLE_MISMATCH',
  SPELLING = 'SPELLING',
}

export enum ReviewItemType {
  DEFINITION = 'DEFINITION',
  EXAMPLE = 'EXAMPLE',
}

export interface ReviewTargetItem {
  type: ReviewItemType;
  id: string;
  wordId: string;
  wordTerm: string;
  text: I18nString;
  translationStatus: TranslationStatus | null;
  reviewReason: string | null;
}

export interface ReviewItemInput {
  type: ReviewItemType;
  id: string;
  seen: { en: string; vi: string };
  vi?: string;
}

export interface ReviewDecisionInput {
  decision: ReviewDecision;
  reason?: ReviewReason;
  items: ReviewItemInput[];
}

export interface ReviewItemUpdate {
  type: ReviewItemType;
  id: string;
  wordId: string;
  wordTerm: string;
  before: {
    vi: string;
    translationStatus: TranslationStatus | null;
    reviewReason: string | null;
  };
  after: {
    text: I18nString;
    vi: string;
    translationStatus: TranslationStatus;
    reviewReason: string | null;
  };
}

export interface ReviewDecisionResult {
  updates: ReviewItemUpdate[];
  unchanged: number;
}

const MAX_VI_LENGTH: Record<ReviewItemType, number> = {
  [ReviewItemType.DEFINITION]: 1000,
  [ReviewItemType.EXAMPLE]: 500,
};

export function applyReviewDecision(
  input: ReviewDecisionInput,
  storedByKey: Map<string, ReviewTargetItem>,
): ReviewDecisionResult {
  if (input.decision === ReviewDecision.REJECT && !input.reason) {
    throw invalidField('reason is required when rejecting', 'reason');
  }
  if (input.decision !== ReviewDecision.REJECT && input.reason !== undefined) {
    throw invalidField('reason is only allowed when rejecting', 'reason');
  }

  const conflicts: string[] = [];
  const resolved: { item: ReviewItemInput; stored: ReviewTargetItem }[] = [];

  input.items.forEach((item, index) => {
    if (item.vi !== undefined) {
      if (input.decision === ReviewDecision.REJECT) {
        throw invalidField(
          'vi cannot be edited when rejecting',
          `items.${index}.vi`,
        );
      }
      const trimmed = item.vi.trim();
      const max = MAX_VI_LENGTH[item.type];
      if (trimmed.length < 1 || trimmed.length > max) {
        throw invalidField(
          `vi must be between 1 and ${max} characters`,
          `items.${index}.vi`,
        );
      }
    }

    const stored = storedByKey.get(`${item.type}:${item.id}`);
    if (!stored) {
      conflicts.push(item.id);
      return;
    }

    if (
      stored.translationStatus === null ||
      stored.translationStatus === TranslationStatus.SOURCED
    ) {
      throw invalidField(
        'only AI-translated items can be reviewed',
        `items.${index}.id`,
      );
    }

    const storedEn = stored.text[Locale.EN] ?? '';
    const storedVi = stored.text[Locale.VI] ?? '';
    if (storedEn !== item.seen.en || storedVi !== item.seen.vi) {
      conflicts.push(item.id);
      return;
    }

    resolved.push({ item, stored });
  });

  if (conflicts.length > 0) {
    throw new AppException(VocabEx.ReviewConflict(conflicts));
  }

  const nextStatus =
    input.decision === ReviewDecision.APPROVE
      ? TranslationStatus.HUMAN_REVIEWED
      : input.decision === ReviewDecision.REJECT
        ? TranslationStatus.AI_REJECTED
        : TranslationStatus.AI_UNREVIEWED;
  const nextReason =
    input.decision === ReviewDecision.REJECT ? (input.reason ?? null) : null;

  const updates: ReviewItemUpdate[] = [];
  let unchanged = 0;

  for (const { item, stored } of resolved) {
    const oldVi = stored.text[Locale.VI] ?? '';
    const nextVi = item.vi !== undefined ? item.vi.trim() : oldVi;
    const isSame =
      stored.translationStatus === nextStatus &&
      stored.reviewReason === nextReason &&
      oldVi === nextVi;
    if (isSame) {
      unchanged += 1;
      continue;
    }
    updates.push({
      type: stored.type,
      id: stored.id,
      wordId: stored.wordId,
      wordTerm: stored.wordTerm,
      before: {
        vi: oldVi,
        translationStatus: stored.translationStatus,
        reviewReason: stored.reviewReason,
      },
      after: {
        text: { ...stored.text, [Locale.VI]: nextVi },
        vi: nextVi,
        translationStatus: nextStatus,
        reviewReason: nextReason,
      },
    });
  }

  return { updates, unchanged };
}
