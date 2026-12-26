import { randomUUID } from 'crypto';
import { TranslationStatus } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import {
  applyReviewDecision,
  ReviewDecision,
  ReviewItemType,
  ReviewReason,
  type ReviewTargetItem,
} from '../review-content';

function target(overrides: Partial<ReviewTargetItem> = {}): ReviewTargetItem {
  return {
    type: ReviewItemType.DEFINITION,
    id: randomUUID(),
    wordId: randomUUID(),
    wordTerm: 'apple',
    text: { en: 'a fruit', vi: 'quả táo' },
    translationStatus: TranslationStatus.AI_UNREVIEWED,
    reviewReason: null,
    ...overrides,
  };
}

describe('applyReviewDecision', () => {
  it('should approve definitions and examples and allow editing vi (AC-287)', () => {
    const def = target();
    const ex = target({
      type: ReviewItemType.EXAMPLE,
      text: { en: 'Eat an apple.', vi: 'Ăn một quả táo.' },
    });
    const stored = new Map([
      [`${def.type}:${def.id}`, def],
      [`${ex.type}:${ex.id}`, ex],
    ]);

    const result = applyReviewDecision(
      {
        decision: ReviewDecision.APPROVE,
        items: [
          {
            type: def.type,
            id: def.id,
            seen: { en: 'a fruit', vi: 'quả táo' },
            vi: 'trái táo',
          },
          {
            type: ex.type,
            id: ex.id,
            seen: { en: 'Eat an apple.', vi: 'Ăn một quả táo.' },
          },
        ],
      },
      stored,
    );

    expect(result.unchanged).toBe(0);
    expect(result.updates).toHaveLength(2);
    expect(result.updates[0].after).toEqual({
      text: { en: 'a fruit', vi: 'trái táo' },
      vi: 'trái táo',
      translationStatus: TranslationStatus.HUMAN_REVIEWED,
      reviewReason: null,
    });
    expect(result.updates[1].after.translationStatus).toBe(
      TranslationStatus.HUMAN_REVIEWED,
    );
  });

  it('should require a reason when rejecting and forbid a reason otherwise (AC-288)', () => {
    const def = target();
    const stored = new Map([[`${def.type}:${def.id}`, def]]);

    expect(() =>
      applyReviewDecision(
        {
          decision: ReviewDecision.REJECT,
          items: [
            {
              type: def.type,
              id: def.id,
              seen: { en: 'a fruit', vi: 'quả táo' },
            },
          ],
        },
        stored,
      ),
    ).toThrow(AppException);

    expect(() =>
      applyReviewDecision(
        {
          decision: ReviewDecision.APPROVE,
          reason: ReviewReason.SPELLING,
          items: [
            {
              type: def.type,
              id: def.id,
              seen: { en: 'a fruit', vi: 'quả táo' },
            },
          ],
        },
        stored,
      ),
    ).toThrow(AppException);
  });

  it('should throw 409 VOCAB_REVIEW_CONFLICT with conflicting ids when seen text differs (AC-290)', () => {
    const def = target();
    const stored = new Map([[`${def.type}:${def.id}`, def]]);

    try {
      applyReviewDecision(
        {
          decision: ReviewDecision.APPROVE,
          items: [
            {
              type: def.type,
              id: def.id,
              seen: { en: 'a fruit', vi: 'stale text' },
            },
          ],
        },
        stored,
      );
      fail('Expected ReviewConflict');
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect(error).toMatchObject({
        code: 'VOCAB_REVIEW_CONFLICT',
        httpStatus: 409,
        errors: [{ field: def.id }],
      });
    }
  });

  it('should reopen a rejected or approved item back to AI_UNREVIEWED with previous vi (AC-291)', () => {
    const def = target({
      text: { en: 'a fruit', vi: 'trái táo' },
      translationStatus: TranslationStatus.AI_REJECTED,
      reviewReason: ReviewReason.WRONG_MEANING,
    });
    const stored = new Map([[`${def.type}:${def.id}`, def]]);

    const result = applyReviewDecision(
      {
        decision: ReviewDecision.REOPEN,
        items: [
          {
            type: def.type,
            id: def.id,
            seen: { en: 'a fruit', vi: 'trái táo' },
            vi: 'quả táo',
          },
        ],
      },
      stored,
    );

    expect(result.updates[0].after).toEqual({
      text: { en: 'a fruit', vi: 'quả táo' },
      vi: 'quả táo',
      translationStatus: TranslationStatus.AI_UNREVIEWED,
      reviewReason: null,
    });
  });

  it('should refuse SOURCED or null status items and reject example vi over 500 chars', () => {
    const sourced = target({ translationStatus: TranslationStatus.SOURCED });
    const ex = target({
      type: ReviewItemType.EXAMPLE,
      text: { en: 'Run.', vi: 'Chạy.' },
    });
    const stored = new Map([
      [`${sourced.type}:${sourced.id}`, sourced],
      [`${ex.type}:${ex.id}`, ex],
    ]);

    expect(() =>
      applyReviewDecision(
        {
          decision: ReviewDecision.APPROVE,
          items: [
            {
              type: sourced.type,
              id: sourced.id,
              seen: { en: 'a fruit', vi: 'quả táo' },
            },
          ],
        },
        stored,
      ),
    ).toThrow(AppException);

    expect(() =>
      applyReviewDecision(
        {
          decision: ReviewDecision.APPROVE,
          items: [
            {
              type: ex.type,
              id: ex.id,
              seen: { en: 'Run.', vi: 'Chạy.' },
              vi: 'a'.repeat(501),
            },
          ],
        },
        stored,
      ),
    ).toThrow(AppException);
  });
});
