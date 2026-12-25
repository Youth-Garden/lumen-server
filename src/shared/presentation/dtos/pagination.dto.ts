import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min, IsEnum } from 'class-validator';

export const MAX_PAGE_LIMIT = 500;
export const MAX_ADMIN_PAGE_LIMIT = 100;
export const MAX_PAGE_NUMBER = 1_000_000;

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

// A property declared again in a subclass loses the checks of its parent.
const PageLimit = (maximum: number): PropertyDecorator =>
  applyDecorators(
    ApiPropertyOptional({
      description: 'Number of items per page',
      minimum: 1,
      maximum,
      default: 20,
    }),
    IsOptional(),
    Type(() => Number),
    IsInt(),
    Min(1),
    Max(maximum),
  );

export class PaginationDto {
  @ApiPropertyOptional({
    description: 'Page number (starts from 1)',
    minimum: 1,
    maximum: MAX_PAGE_NUMBER,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_NUMBER)
  page: number = 1;

  @PageLimit(MAX_PAGE_LIMIT)
  limit: number = 20;
}

export class AdminPaginationDto extends PaginationDto {
  @PageLimit(MAX_ADMIN_PAGE_LIMIT)
  declare limit: number;
}

export class BaseFilterDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Search term' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: SortOrder, default: SortOrder.DESC })
  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder = SortOrder.DESC;
}
