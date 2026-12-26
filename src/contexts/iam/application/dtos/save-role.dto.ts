import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDefined,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Permission } from '../../../../shared/constants/enums';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class RoleNameDto {
  @ApiProperty({ minLength: 1, maxLength: 60 })
  @Transform(trimString)
  @IsString()
  @Length(1, 60)
  en: string;

  @ApiProperty({ minLength: 1, maxLength: 60 })
  @Transform(trimString)
  @IsString()
  @Length(1, 60)
  vi: string;
}

export class RoleDescriptionDto {
  @ApiPropertyOptional({ maxLength: 300 })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  en?: string;

  @ApiPropertyOptional({ maxLength: 300 })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  vi?: string;
}

export class CreateRoleDto {
  @ApiProperty({ type: RoleNameDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => RoleNameDto)
  name: RoleNameDto;

  @ApiPropertyOptional({ type: RoleDescriptionDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RoleDescriptionDto)
  description?: RoleDescriptionDto | null;

  @ApiProperty({ enum: Permission, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsEnum(Permission, { each: true })
  permissions: Permission[];
}

export class UpdateRoleDto extends CreateRoleDto {
  @ApiProperty({ description: 'The version that was opened for editing' })
  @IsInt()
  @Min(1)
  version: number;
}
