import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  AdminListDto,
  trimText,
} from '../../../../shared/presentation/dtos/admin-list.dto';
import {
  CloseReportStatus,
  ContentReportReason,
  ContentReportStatus,
} from '../../domain/content-report';
import {
  ADMIN_REPORT_SORTS,
  type AdminReportSort,
} from '../ports/content-report.repository';

export class CreateContentReportDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  wordId: string;

  @ApiProperty({ enum: ContentReportReason })
  @IsEnum(ContentReportReason)
  reason: ContentReportReason;

  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf(
    ({ reason, note }: CreateContentReportDto) =>
      reason === ContentReportReason.OTHER || note !== undefined,
  )
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  note?: string;
}

export class ListAdminReportsDto extends AdminListDto {
  @ApiPropertyOptional({
    enum: ContentReportStatus,
    default: ContentReportStatus.OPEN,
  })
  @IsOptional()
  @IsEnum(ContentReportStatus)
  status: ContentReportStatus = ContentReportStatus.OPEN;

  @ApiPropertyOptional({ enum: ContentReportReason, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(ContentReportReason, { each: true })
  reason?: ContentReportReason[];

  @ApiPropertyOptional({ enum: ADMIN_REPORT_SORTS, default: '-count' })
  @IsOptional()
  @IsIn(ADMIN_REPORT_SORTS)
  sort: AdminReportSort = '-count';
}

export class CloseWordReportsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  wordId: string;

  @ApiProperty({ enum: CloseReportStatus })
  @IsEnum(CloseReportStatus)
  status: CloseReportStatus;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  seenLatestAt: string;
}
