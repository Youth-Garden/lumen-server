import { ApiProperty } from '@nestjs/swagger';
import { AuditActorType } from '../../../../shared/constants/enums';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';

export class AuditActorDto {
  @ApiProperty({ enum: AuditActorType })
  type: AuditActorType;

  @ApiProperty({ type: String, nullable: true })
  id: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null when the account has no name or is gone',
  })
  fullName: string | null;
}

export class AuditLogResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ type: AuditActorDto })
  actor: AuditActorDto;

  @ApiProperty({ example: 'vocabulary.update' })
  action: string;

  @ApiProperty({ example: 'WORD' })
  targetType: string;

  @ApiProperty({ type: String, nullable: true })
  targetId: string | null;

  @ApiProperty({ type: String, nullable: true })
  targetLabel: string | null;

  @ApiProperty({ type: Object, nullable: true })
  before: Record<string, unknown> | null;

  @ApiProperty({ type: Object, nullable: true })
  after: Record<string, unknown> | null;

  @ApiProperty({ type: String, nullable: true })
  batchId: string | null;
}

export class AuditLogListResponseDto extends PaginatedResponseDto<AuditLogResponseDto> {
  @ApiProperty({ type: [AuditLogResponseDto] })
  declare items: AuditLogResponseDto[];
}
