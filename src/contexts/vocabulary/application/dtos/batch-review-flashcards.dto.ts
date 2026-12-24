import {
  IsUUID,
  IsNotEmpty,
  IsBoolean,
  IsOptional,
  IsArray,
  ValidateNested,
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const MAX_REVIEW_BATCH_SIZE = 500;

export class ReviewFlashcardItemDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  flashcardId: string;

  @ApiProperty({
    example: true,
    description: 'Whether the user answered correctly',
  })
  @IsBoolean()
  isCorrect: boolean;

  @ApiPropertyOptional({
    example: false,
    description:
      'Whether the user marked the word as Known (Fast-track to level 5)',
  })
  @IsOptional()
  @IsBoolean()
  isFastTrackKnown?: boolean;

  @ApiPropertyOptional({
    example: false,
    description:
      'Whether the user marked the word as Temp Memory (Fast-track to level 2)',
  })
  @IsOptional()
  @IsBoolean()
  isFastTrackTempMemory?: boolean;

  @ApiPropertyOptional({
    example: false,
    description:
      'Whether to reset the word progress completely to unlearned (Level 0, Step 0)',
  })
  @IsOptional()
  @IsBoolean()
  isResetToUnlearned?: boolean;
}

export class BatchReviewFlashcardsDto {
  @ApiProperty({
    type: [ReviewFlashcardItemDto],
    description: 'List of flashcard reviews to record in batch',
    minItems: 1,
    maxItems: MAX_REVIEW_BATCH_SIZE,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_REVIEW_BATCH_SIZE)
  @ArrayUnique((review?: ReviewFlashcardItemDto) => review?.flashcardId, {
    message: 'each flashcardId must appear only once',
  })
  @ValidateNested({ each: true })
  @Type(() => ReviewFlashcardItemDto)
  reviews: ReviewFlashcardItemDto[];
}
