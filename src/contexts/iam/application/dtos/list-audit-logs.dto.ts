import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { AdminPaginationDto } from '../../../../shared/presentation/dtos/pagination.dto';
import { IsBefore } from '../../../../shared/presentation/validators/is-before.validator';

export class ListAuditLogsDto extends AdminPaginationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  targetId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @ApiPropertyOptional({ example: 'vocabulary.update' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  action?: string;

  @ApiPropertyOptional({ example: 'WORD' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  targetType?: string;

  @ApiPropertyOptional({ description: 'Inclusive ISO date and time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  @IsBefore('to')
  from?: Date;

  @ApiPropertyOptional({ description: 'Exclusive ISO date and time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}
