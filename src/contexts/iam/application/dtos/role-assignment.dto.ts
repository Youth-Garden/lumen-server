import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
} from 'class-validator';
import { PaginationDto } from '../../../../shared/presentation/dtos/pagination.dto';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class AssignRoleDto {
  @ApiProperty({ example: 'user@example.com' })
  @Transform(trimString)
  @IsEmail()
  email: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  roleId: string;
}

export class ListStaffDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Part of a name or email' })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  roleId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @Max(100)
  declare limit: number;
}
