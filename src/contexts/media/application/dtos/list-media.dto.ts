import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { AdminPaginationDto } from '../../../../shared/presentation/dtos/pagination.dto';
import { MediaKind } from '../../domain/enums/media.enum';
import type { MediaSort } from '../ports/media-asset.repository';

const SORTS: MediaSort[] = ['createdAt', '-createdAt', 'bytes', '-bytes'];
const BOOLEANS = new Map<unknown, boolean>([
  ['true', true],
  ['false', false],
]);

export class ListMediaDto extends AdminPaginationDto {
  @ApiPropertyOptional({ enum: MediaKind })
  @IsOptional()
  @IsEnum(MediaKind)
  kind?: MediaKind;

  @ApiPropertyOptional({ description: 'Part of the file name' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => BOOLEANS.get(value) ?? value)
  @IsBoolean()
  used?: boolean;

  @ApiPropertyOptional({ enum: SORTS, default: '-createdAt' })
  @IsOptional()
  @IsIn(SORTS)
  sort: MediaSort = '-createdAt';
}
