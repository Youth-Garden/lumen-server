import { ApiProperty } from '@nestjs/swagger';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { WordDefinitionResponseDto } from './word-definition.response.dto';

export class FolderResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'object' }] })
  name: Record<string, string> | string;

  @ApiProperty({
    nullable: true,
    oneOf: [{ type: 'string' }, { type: 'object' }],
  })
  description: Record<string, string> | string | null;

  @ApiProperty({
    nullable: true,
    oneOf: [{ type: 'string' }, { type: 'object' }],
  })
  category: Record<string, string> | string | null;

  @ApiProperty()
  isSystem: boolean;

  @ApiProperty({ nullable: true, required: false })
  imageUrl?: string | null;

  @ApiProperty()
  wordCount: number;

  @ApiProperty({ required: false })
  flashcardCount?: number;

  @ApiProperty({ required: false })
  learnedCount?: number;

  @ApiProperty({ required: false })
  dueCount?: number;
}

export class FolderDetailResponseDto extends FolderResponseDto {}

export class FlashcardSummaryDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  wordId: string;

  @ApiProperty()
  term: string;

  @ApiProperty({ nullable: true, required: false, type: Object })
  topic?: I18nString | null;

  @ApiProperty({ nullable: true, required: false })
  topicImageUrl?: string | null;

  @ApiProperty({ nullable: true })
  phonetic: string | null;

  @ApiProperty({ nullable: true, required: false })
  phoneticUs?: string | null;

  @ApiProperty({ nullable: true, required: false })
  phoneticUk?: string | null;

  @ApiProperty({ nullable: true })
  audioUrl: string | null;

  @ApiProperty({ nullable: true, required: false })
  audioUsUrl?: string | null;

  @ApiProperty({ nullable: true, required: false })
  audioUkUrl?: string | null;

  @ApiProperty({ nullable: true })
  cefrLevel: string | null;

  @ApiProperty()
  cefrLevelEstimated: boolean;

  @ApiProperty({ nullable: true, required: false })
  imageUrl?: string | null;

  @ApiProperty({ nullable: true, required: false })
  level?: number;

  @ApiProperty({ nullable: true, required: false })
  learningStep?: number;

  @ApiProperty({ nullable: true, required: false })
  masteryScore?: number;

  @ApiProperty({ nullable: true, required: false })
  isWilted?: boolean;

  @ApiProperty({ type: [WordDefinitionResponseDto] })
  definitions: WordDefinitionResponseDto[];
}

export class FolderFlashcardsResponseDto extends PaginatedResponseDto<FlashcardSummaryDto> {}
