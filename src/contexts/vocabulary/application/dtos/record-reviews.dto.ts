import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsUUID,
  isRFC3339,
  Max,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
  type ValidationArguments,
} from 'class-validator';
import { MemoryRating } from '../../domain/memory/memory-state';
import {
  ExerciseResult,
  ExerciseType,
  IntroAnswer,
  type ReviewEvidence,
  ReviewKind,
} from '../../domain/memory/review';
import type { ReviewInput } from '../commands/record-reviews.command';

export const MAX_REVIEWS_PER_REQUEST = 200;
const MAX_EXERCISES = 3;
const MAX_HINTS = 50;
const MAX_ANSWER_MS = 60 * 60 * 1000;

type RatingName = keyof typeof MemoryRating;
const RATING_NAMES: Record<RatingName, RatingName> = {
  AGAIN: 'AGAIN',
  HARD: 'HARD',
  GOOD: 'GOOD',
  EASY: 'EASY',
};

const IsInstant = () =>
  ValidateBy({
    name: 'isInstant',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' &&
        isRFC3339(value) &&
        !Number.isNaN(Date.parse(value)),
      defaultMessage: () => '$property must be a time with a time zone',
    },
  });

/** Refused for reviews of another kind, and required unless optional. */
const OnlyFor = (kind: ReviewKind, { isOptional = false } = {}) =>
  applyDecorators(
    ValidateIf(
      (review: StudyReviewDto, value: unknown) =>
        (review.kind === kind && !isOptional) || value !== undefined,
    ),
    ValidateBy({
      name: 'onlyFor',
      validator: {
        validate: (_value: unknown, args?: ValidationArguments) =>
          (args?.object as StudyReviewDto).kind === kind,
        defaultMessage: () => `$property is only for kind ${kind}`,
      },
    }),
  );

const HasTypingWhenPassed = () =>
  ValidateBy({
    name: 'hasTypingWhenPassed',
    validator: {
      validate: (value: unknown, args?: ValidationArguments) =>
        (args?.object as StudyReviewDto).result !== ExerciseResult.PASSED ||
        (Array.isArray(value) && value.includes(ExerciseType.TYPING)),
      defaultMessage: () => '$property must include TYPING when passed',
    },
  });

const toLowerCase = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.toLowerCase() : value;

export class StudyReviewDto {
  @ApiProperty({ format: 'uuid', description: 'Created by the client' })
  @Transform(toLowerCase)
  @IsUUID()
  id: string;

  @ApiProperty({ format: 'uuid' })
  @Transform(toLowerCase)
  @IsUUID()
  wordId: string;

  @ApiProperty({ format: 'date-time', description: 'Device clock' })
  @IsInstant()
  reviewedAt: string;

  @ApiProperty({ enum: ReviewKind })
  @IsEnum(ReviewKind)
  kind: ReviewKind;

  @ApiPropertyOptional({ enum: IntroAnswer, description: 'With INTRO' })
  @OnlyFor(ReviewKind.INTRO)
  @IsEnum(IntroAnswer)
  answer?: IntroAnswer;

  @ApiPropertyOptional({ enum: ExerciseResult, description: 'With EXERCISE' })
  @OnlyFor(ReviewKind.EXERCISE)
  @IsEnum(ExerciseResult)
  result?: ExerciseResult;

  @ApiPropertyOptional({
    enum: ExerciseType,
    isArray: true,
    minItems: 1,
    maxItems: MAX_EXERCISES,
    description: 'With EXERCISE. A passed word must include TYPING.',
  })
  @OnlyFor(ReviewKind.EXERCISE)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_EXERCISES)
  @IsEnum(ExerciseType, { each: true })
  @HasTypingWhenPassed()
  exercises?: ExerciseType[];

  @ApiPropertyOptional({ minimum: 0, maximum: MAX_HINTS, default: 0 })
  @OnlyFor(ReviewKind.EXERCISE, { isOptional: true })
  @IsInt()
  @Min(0)
  @Max(MAX_HINTS)
  hintsUsed?: number;

  @ApiPropertyOptional({ enum: RATING_NAMES, description: 'With SELF_RATING' })
  @OnlyFor(ReviewKind.SELF_RATING)
  @IsEnum(RATING_NAMES)
  rating?: RatingName;

  @ApiPropertyOptional({ minimum: 0, maximum: MAX_ANSWER_MS })
  @ValidateIf((_: StudyReviewDto, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(MAX_ANSWER_MS)
  answerMs?: number;
}

export class RecordReviewsDto {
  @ApiProperty({
    format: 'date-time',
    description: 'Device clock when sending, used to correct reviewedAt',
  })
  @IsInstant()
  sentAt: string;

  @ApiProperty({
    type: [StudyReviewDto],
    minItems: 1,
    maxItems: MAX_REVIEWS_PER_REQUEST,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_REVIEWS_PER_REQUEST)
  @ArrayUnique((review: StudyReviewDto | null) => review?.id)
  @ValidateNested({ each: true })
  @Type(() => StudyReviewDto)
  reviews: StudyReviewDto[];
}

export function toReviewInput(review: StudyReviewDto): ReviewInput {
  return {
    id: review.id,
    wordId: review.wordId,
    reviewedAt: new Date(review.reviewedAt),
    evidence: toEvidence(review),
  };
}

function toEvidence(review: StudyReviewDto): ReviewEvidence {
  const answerMs = review.answerMs ?? null;
  const { kind, answer, result, exercises, hintsUsed, rating } = review;
  if (kind === ReviewKind.INTRO && answer) return { kind, answer, answerMs };
  if (kind === ReviewKind.SELF_RATING && rating) {
    return { kind, rating: MemoryRating[rating], answerMs };
  }
  if (kind === ReviewKind.EXERCISE && result && exercises) {
    return { kind, result, exercises, hintsUsed: hintsUsed ?? 0, answerMs };
  }
  throw new Error(`Review ${review.id} was not validated.`);
}
