import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Max, MaxLength } from 'class-validator';
import { PaginationDto } from './pagination.dto';

const MAX_SEARCH_LENGTH = 100;

export const trimText = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class AdminListDto extends PaginationDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @Max(100)
  declare limit: number;

  @ApiPropertyOptional({ maxLength: MAX_SEARCH_LENGTH })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(MAX_SEARCH_LENGTH)
  search?: string;
}
