import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TranslationStatus } from '../../../../shared/constants/enums';
import {
  AdminPaginationDto,
  SortOrder,
} from '../../../../shared/presentation/dtos/pagination.dto';
import { MaterialLevel } from '../../domain/enums/material.enum';

export enum AdminMaterialSort {
  TITLE = 'title',
  LEVEL = 'level',
  UPDATED_AT = 'updatedAt',
}

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const toStringArray = ({ value }: { value: unknown }): unknown => {
  if (value === undefined || value === null || value === '') return undefined;
  return Array.isArray(value) ? value : [value];
};

export class ListAdminMaterialsDto extends AdminPaginationDto {
  @ApiPropertyOptional({ description: 'Search by title or slug' })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: MaterialLevel, isArray: true })
  @Transform(toStringArray)
  @IsOptional()
  @IsArray()
  @IsEnum(MaterialLevel, { each: true })
  level?: MaterialLevel[];

  @ApiPropertyOptional({ enum: TranslationStatus, isArray: true })
  @Transform(toStringArray)
  @IsOptional()
  @IsArray()
  @IsEnum(TranslationStatus, { each: true })
  status?: TranslationStatus[];

  @ApiPropertyOptional({
    enum: AdminMaterialSort,
    default: AdminMaterialSort.UPDATED_AT,
  })
  @IsOptional()
  @IsEnum(AdminMaterialSort)
  sort?: AdminMaterialSort;

  @ApiPropertyOptional({ enum: SortOrder, default: SortOrder.DESC })
  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder;
}

export class AdminMaterialI18nDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  en?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  vi?: string;
}

export class UpdateAdminMaterialSentenceDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsString()
  @MaxLength(1000)
  vi: string;
}

export class UpdateAdminMaterialDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;

  @ApiPropertyOptional({ type: AdminMaterialI18nDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AdminMaterialI18nDto)
  title?: AdminMaterialI18nDto;

  @ApiPropertyOptional({ type: AdminMaterialI18nDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => AdminMaterialI18nDto)
  description?: AdminMaterialI18nDto | null;

  @ApiPropertyOptional({ type: [UpdateAdminMaterialSentenceDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateAdminMaterialSentenceDto)
  sentences?: UpdateAdminMaterialSentenceDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  approve?: boolean;
}
