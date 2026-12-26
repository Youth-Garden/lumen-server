import { ApiProperty } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { CefrLevel } from '../../domain/types/cefr-level';

export class StudyPreferencesResponseDto {
  @ApiProperty({ enum: CefrLevel, nullable: true })
  level: CefrLevel | null;

  @ApiProperty({ type: String, nullable: true })
  currentFolderId: string | null;

  @ApiProperty()
  isOnboarded: boolean;
}

export class SavedStudyPreferencesResponseDto {
  @ApiProperty({ enum: CefrLevel, nullable: true })
  level: CefrLevel | null;

  @ApiProperty({ type: String, nullable: true })
  currentFolderId: string | null;
}

export class StudySuggestionDto {
  @ApiProperty()
  folderId: string;

  @ApiProperty({ type: Object })
  name: I18nString;

  @ApiProperty({ type: Object, nullable: true })
  description: I18nString | null;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  wordCount: number;

  @ApiProperty()
  wordsAtLevel: number;
}
