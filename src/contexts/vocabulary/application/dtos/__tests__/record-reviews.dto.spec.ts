import { randomUUID } from 'crypto';
import { AppException } from '../../../../../shared/domain/exceptions';
import { createValidationPipe } from '../../../../../shared/presentation/pipes/validation.pipe';
import { MemoryRating } from '../../../domain/memory/memory-state';
import { RecordReviewsDto, toReviewInput } from '../record-reviews.dto';

const time = '2026-01-05T08:00:00.123+07:00';
const base = () => ({
  id: randomUUID(),
  wordId: randomUUID(),
  reviewedAt: time,
});
const intro = () => ({ ...base(), kind: 'INTRO', answer: 'LEARN' });
const rating = () => ({ ...base(), kind: 'SELF_RATING', rating: 'HARD' });
const exercise = () => ({
  ...base(),
  kind: 'EXERCISE',
  result: 'PASSED',
  exercises: ['CHOICE_TERM', 'TYPING'],
});

const parse = async (reviews: unknown, sentAt: unknown = time) => {
  const dto: unknown = await createValidationPipe().transform(
    { sentAt, reviews },
    { type: 'body', metatype: RecordReviewsDto },
  );
  return (dto as RecordReviewsDto).reviews.map(toReviewInput);
};
const getErrorFields = async (reviews: unknown, sentAt?: unknown) => {
  try {
    await parse(reviews, sentAt);
    return [];
  } catch (error) {
    if (!(error instanceof AppException)) throw error;
    return error.errors?.map(({ field }) => field);
  }
};

describe('RecordReviewsDto', () => {
  it('should accept every kind and keep what the client sent', async () => {
    const [first, second, third] = await parse([
      intro(),
      { ...rating(), answerMs: 1200 },
      exercise(),
    ]);

    expect(first.reviewedAt).toEqual(new Date('2026-01-05T01:00:00.123Z'));
    expect(first.evidence).toEqual({
      kind: 'INTRO',
      answer: 'LEARN',
      answerMs: null,
    });
    expect(second.evidence).toEqual({
      kind: 'SELF_RATING',
      rating: MemoryRating.HARD,
      answerMs: 1200,
    });
    expect(third.evidence).toEqual({
      kind: 'EXERCISE',
      result: 'PASSED',
      exercises: ['CHOICE_TERM', 'TYPING'],
      hintsUsed: 0,
      answerMs: null,
    });
  });

  it('should refuse the same id in another letter case', async () => {
    const review = intro();

    expect(
      await getErrorFields([
        review,
        { ...review, id: review.id.toUpperCase() },
      ]),
    ).toEqual(['reviews']);
  });

  it.each([
    [
      'passed without typing',
      { ...exercise(), exercises: ['CHOICE_TERM'] },
      'exercises',
    ],
    ['no exercises', { ...exercise(), exercises: [] }, 'exercises'],
    [
      'four exercises',
      { ...exercise(), exercises: Array(4).fill('TYPING') },
      'exercises',
    ],
    [
      'an unknown exercise',
      { ...exercise(), exercises: ['TYPING', 'X'] },
      'exercises',
    ],
    ['too many hints', { ...exercise(), hintsUsed: 51 }, 'hintsUsed'],
    ['no result', { ...exercise(), result: undefined }, 'result'],
    ['a rating with an exercise', { ...exercise(), rating: 'GOOD' }, 'rating'],
    ['hints with a rating', { ...rating(), hintsUsed: 0 }, 'hintsUsed'],
    [
      'null for a field of another kind',
      { ...rating(), answer: null },
      'answer',
    ],
    ['a numeric rating', { ...rating(), rating: 3 }, 'rating'],
    ['an unknown kind', { ...rating(), kind: 'X' }, 'kind'],
    ['no answer', { ...intro(), answer: undefined }, 'answer'],
    [
      'a time without a zone',
      { ...intro(), reviewedAt: '2026-01-05T08:00:00' },
      'reviewedAt',
    ],
    [
      'an impossible time',
      { ...intro(), reviewedAt: '2026-01-05T08:00:60Z' },
      'reviewedAt',
    ],
    ['a long answer time', { ...intro(), answerMs: 3_600_001 }, 'answerMs'],
    ['a bad id', { ...intro(), id: 'x' }, 'id'],
  ])('should refuse %s', async (_, review, field) => {
    expect(await getErrorFields([review])).toContain(`reviews.0.${field}`);
  });

  it('should refuse a bad list or sending time', async () => {
    expect(await getErrorFields([])).toEqual(['reviews']);
    expect(await getErrorFields([null])).not.toEqual([]);
    expect(await getErrorFields(Array.from({ length: 201 }, intro))).toEqual([
      'reviews',
    ]);
    expect(await getErrorFields([intro()], 'now')).toEqual(['sentAt']);
  });
});
