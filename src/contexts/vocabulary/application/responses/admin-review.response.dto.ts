import { ApiProperty } from '@nestjs/swagger';
import { TranslationStatus } from '../../../../shared/constants/enums';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import type { DefinitionPronunciation } from '../../domain/definition-pronunciation';
import type {
  AdminContentSummary,
  AdminReviewExample,
  AdminReviewItem,
} from '../ports/admin-review.repository';

export class AdminReviewWordDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  term: string;

  @ApiProperty({ type: String, nullable: true })
  phoneticUs: string | null;

  @ApiProperty({ type: String, nullable: true })
  phoneticUk: string | null;

  @ApiProperty({ type: String, nullable: true })
  cefrLevel: string | null;
}

export class AdminReviewExampleDto implements AdminReviewExample {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: Object })
  sentence: I18nString;

  @ApiProperty({ type: String, nullable: true })
  source: string | null;

  @ApiProperty({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty({ type: String, nullable: true })
  reviewReason: string | null;
}

export class AdminReviewItemDto implements AdminReviewItem {
  @ApiProperty()
  definitionId: string;

  @ApiProperty({ type: AdminReviewWordDto })
  word: AdminReviewWordDto;

  @ApiProperty()
  partOfSpeech: string;

  @ApiProperty({ type: Object })
  definition: I18nString;

  @ApiProperty({ type: Object, nullable: true })
  pronunciation: DefinitionPronunciation | null;

  @ApiProperty({ type: String, nullable: true })
  source: string | null;

  @ApiProperty({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty({ type: String, nullable: true })
  reviewReason: string | null;

  @ApiProperty({ type: [AdminReviewExampleDto] })
  examples: AdminReviewExampleDto[];
}

export class AdminReviewListResponseDto extends PaginatedResponseDto<AdminReviewItemDto> {
  @ApiProperty({ type: [AdminReviewItemDto] })
  declare items: AdminReviewItemDto[];
}

export class AdminContentMissingSummaryDto {
  @ApiProperty()
  ipa: number;

  @ApiProperty()
  audio: number;

  @ApiProperty()
  image: number;

  @ApiProperty()
  example: number;
}

export class AdminContentSummaryResponseDto implements AdminContentSummary {
  @ApiProperty()
  words: number;

  @ApiProperty()
  waiting: number;

  @ApiProperty()
  rejected: number;

  @ApiProperty({ type: AdminContentMissingSummaryDto })
  missing: AdminContentMissingSummaryDto;
}
