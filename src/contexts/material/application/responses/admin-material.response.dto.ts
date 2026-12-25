import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TranslationStatus } from '../../../../shared/constants/enums';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { MaterialLevel, MaterialType } from '../../domain/enums/material.enum';
import type { MaterialSources } from '../../domain/types/material-source.type';

export class AdminMaterialSummaryResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional({ nullable: true })
  slug: string | null;

  @ApiProperty({ example: { en: 'At the Airport', vi: 'Ở sân bay' } })
  title: I18nString;

  @ApiPropertyOptional({ nullable: true })
  description: I18nString | null;

  @ApiProperty({ enum: MaterialType })
  type: MaterialType;

  @ApiPropertyOptional({ enum: MaterialLevel, nullable: true })
  level: MaterialLevel | null;

  @ApiPropertyOptional({ nullable: true })
  duration: number | null;

  @ApiProperty()
  sentenceCount: number;

  @ApiProperty()
  hasAudio: boolean;

  @ApiPropertyOptional({ enum: TranslationStatus, nullable: true })
  translationStatus: TranslationStatus | null;

  @ApiProperty()
  version: number;

  @ApiProperty()
  updatedAt: Date;
}

export class AdminMaterialListResponseDto extends PaginatedResponseDto<AdminMaterialSummaryResponseDto> {
  @ApiProperty({ type: [AdminMaterialSummaryResponseDto] })
  declare items: AdminMaterialSummaryResponseDto[];
}

export class AdminMaterialSentenceResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  sequenceNumber: number;

  @ApiProperty({ example: { en: 'Good morning.', vi: 'Chào buổi sáng.' } })
  text: I18nString;

  @ApiPropertyOptional({ nullable: true })
  startTime: number | null;

  @ApiPropertyOptional({ nullable: true })
  endTime: number | null;
}

export class AdminMaterialDetailResponseDto extends AdminMaterialSummaryResponseDto {
  @ApiPropertyOptional({ nullable: true })
  mediaUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  sources: MaterialSources | null;

  @ApiProperty({ type: [AdminMaterialSentenceResponseDto] })
  sentences: AdminMaterialSentenceResponseDto[];
}

export class AdminMaterialVersionResponseDto {
  @ApiProperty()
  version: number;

  constructor(version: number) {
    this.version = version;
  }
}
