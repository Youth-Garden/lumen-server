import { ApiProperty } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { TranslationStatus } from '../../../vocabulary/domain/types/word-source.type';
import { MaterialLevel, MaterialType } from '../../domain/enums/material.enum';

export class MaterialSummaryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ type: Object })
  title: I18nString;

  @ApiProperty({ type: Object, nullable: true })
  description: I18nString | null;

  @ApiProperty({ enum: MaterialType })
  type: MaterialType;

  @ApiProperty({ enum: MaterialLevel, nullable: true })
  level: MaterialLevel | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Seconds' })
  duration: number | null;

  @ApiProperty({ type: String, nullable: true })
  thumbnailUrl: string | null;

  @ApiProperty()
  sentenceCount: number;

  @ApiProperty({ description: 'False means that the browser reads it aloud' })
  hasAudio: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Best score of the caller, null when never done',
  })
  bestScore: number | null;
}

export class MaterialListResponseDto extends PaginatedResponseDto<MaterialSummaryResponseDto> {
  @ApiProperty({ type: [MaterialSummaryResponseDto] })
  declare items: MaterialSummaryResponseDto[];
}

export class MaterialSentenceResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  sequenceNumber: number;

  @ApiProperty({ type: Number, nullable: true, description: 'Seconds' })
  startTime: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Seconds' })
  endTime: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The sentence, only when the lesson has no audio file',
  })
  speechText: string | null;
}

export class MaterialResponseDto extends MaterialSummaryResponseDto {
  @ApiProperty({ type: String, nullable: true })
  mediaUrl: string | null;

  @ApiProperty({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty({ type: [MaterialSentenceResponseDto] })
  sentences: MaterialSentenceResponseDto[];
}
