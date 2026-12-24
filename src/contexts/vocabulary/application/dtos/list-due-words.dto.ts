import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import { PaginationDto } from '../../../../shared/presentation/dtos/pagination.dto';

export class ListDueWordsDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Filter due words by specific folder ID',
  })
  @ValidateIf(
    (dto: ListDueWordsDto) =>
      dto.folderId !== undefined || dto.topic !== undefined,
  )
  @IsUUID()
  folderId?: string;

  @ApiPropertyOptional({
    description: 'Filter by topic ID or name. Requires folderId.',
  })
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional({
    description: 'Whether to include new unstudied words',
    example: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeNew?: boolean;
}
