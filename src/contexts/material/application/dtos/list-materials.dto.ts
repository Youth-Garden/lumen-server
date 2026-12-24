import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../../../shared/presentation/dtos/pagination.dto';
import { MaterialLevel, MaterialType } from '../../domain/enums/material.enum';

export class ListMaterialsDto extends PaginationDto {
  @ApiPropertyOptional({ enum: MaterialType })
  @IsOptional()
  @IsEnum(MaterialType)
  type?: MaterialType;

  @ApiPropertyOptional({ enum: MaterialLevel })
  @IsOptional()
  @IsEnum(MaterialLevel)
  level?: MaterialLevel;
}
