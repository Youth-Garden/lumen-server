import { ApiProperty } from '@nestjs/swagger';
import { TranslationStatus } from '../../../../shared/constants/enums';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import type { DefinitionPronunciation } from '../../domain/definition-pronunciation';
import type {
  ExampleAttribution,
  WordSources,
} from '../../domain/types/word-source.type';
import type {
  DefinitionContent,
  ExampleContent,
  WordContent,
} from '../../domain/word-content';
import {
  type AdminWordItem,
  MissingItem,
  type WordDeleteImpact,
  type WordFolder,
} from '../ports/admin-word.repository';

export class AdminWordItemDto implements AdminWordItem {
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

  @ApiProperty()
  isCefrEstimated: boolean;

  @ApiProperty({ type: String, nullable: true })
  partOfSpeech: string | null;

  @ApiProperty({ type: Object, nullable: true })
  meaning: I18nString | null;

  @ApiProperty({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty({ enum: MissingItem, isArray: true })
  missing: MissingItem[];

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  version: number;
}

export class AdminWordListResponseDto extends PaginatedResponseDto<AdminWordItemDto> {
  @ApiProperty({ type: [AdminWordItemDto] })
  declare items: AdminWordItemDto[];
}

export class AdminExampleDto implements ExampleContent {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: Object })
  sentence: I18nString;

  @ApiProperty({ type: String, nullable: true })
  source: string | null;

  @ApiProperty({ type: String, nullable: true })
  sourceRef: string | null;

  @ApiProperty({ type: Object, nullable: true })
  attribution: ExampleAttribution | null;

  @ApiProperty({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty({ type: String, nullable: true })
  reviewReason: string | null;
}

export class AdminDefinitionDto implements Omit<
  DefinitionContent,
  'synonyms' | 'antonyms'
> {
  @ApiProperty()
  id: string;

  @ApiProperty()
  partOfSpeech: string;

  @ApiProperty({ type: Object })
  definition: I18nString;

  @ApiProperty({ type: String, nullable: true })
  source: string | null;

  @ApiProperty({ type: String, nullable: true })
  sourceRef: string | null;

  @ApiProperty({ type: String, nullable: true })
  translationSource: string | null;

  @ApiProperty({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty({ type: String, nullable: true })
  reviewReason: string | null;

  @ApiProperty({ type: Object, nullable: true })
  pronunciation: DefinitionPronunciation | null;

  @ApiProperty({ type: [String] })
  synonyms: string[];

  @ApiProperty({ type: [String] })
  antonyms: string[];

  @ApiProperty({ type: [AdminExampleDto] })
  examples: AdminExampleDto[];
}

export class WordFolderDto implements WordFolder {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: Object })
  name: I18nString;

  @ApiProperty({ type: String, nullable: true })
  topicId: string | null;

  @ApiProperty({ type: Object, nullable: true })
  topicName: I18nString | null;
}

export class AdminWordDetailResponseDto implements Omit<
  WordContent,
  'definitions'
> {
  @ApiProperty()
  id: string;

  @ApiProperty()
  version: number;

  @ApiProperty()
  term: string;

  @ApiProperty({ type: String, nullable: true })
  phoneticUs: string | null;

  @ApiProperty({ type: String, nullable: true })
  phoneticUk: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUsUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  audioUkUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  cefrLevel: string | null;

  @ApiProperty()
  isCefrEstimated: boolean;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty({ type: Object, nullable: true })
  sources: WordSources | null;

  @ApiProperty({ type: [AdminDefinitionDto] })
  definitions: AdminDefinitionDto[];

  @ApiProperty({ type: [WordFolderDto], description: 'System folders only' })
  folders: WordFolderDto[];
}

export class WordVersionResponseDto {
  @ApiProperty()
  version: number;
}

export class WordDeleteImpactResponseDto implements WordDeleteImpact {
  @ApiProperty()
  folders: number;

  @ApiProperty()
  privateFolders: number;

  @ApiProperty()
  learners: number;
}
