import { ApiProperty } from '@nestjs/swagger';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { ContentReportReason } from '../../domain/content-report';
import type {
  AdminReportGroupItem,
  ReportReasonCount,
} from '../ports/content-report.repository';

export class ReportReasonCountDto implements ReportReasonCount {
  @ApiProperty({ enum: ContentReportReason })
  reason: ContentReportReason;

  @ApiProperty()
  count: number;
}

export class AdminReportGroupItemDto implements AdminReportGroupItem {
  @ApiProperty()
  wordId: string;

  @ApiProperty()
  term: string;

  @ApiProperty({ type: [ReportReasonCountDto] })
  reasons: ReportReasonCountDto[];

  @ApiProperty({ type: [String] })
  notes: string[];

  @ApiProperty()
  count: number;

  @ApiProperty()
  latestAt: Date;
}

export class AdminReportListResponseDto extends PaginatedResponseDto<AdminReportGroupItemDto> {
  @ApiProperty({ type: [AdminReportGroupItemDto] })
  declare items: AdminReportGroupItemDto[];
}

export class CloseWordReportsResponseDto {
  @ApiProperty()
  changed: number;
}
