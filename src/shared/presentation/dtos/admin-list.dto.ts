import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { AdminPaginationDto } from './pagination.dto';

const MAX_SEARCH_LENGTH = 100;

export const trimText = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class AdminListDto extends AdminPaginationDto {
  @ApiPropertyOptional({ maxLength: MAX_SEARCH_LENGTH })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(MAX_SEARCH_LENGTH)
  search?: string;
}
