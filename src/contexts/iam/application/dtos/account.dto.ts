import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { AdminPaginationDto } from '../../../../shared/presentation/dtos/pagination.dto';
import { IsBefore } from '../../../../shared/presentation/validators/is-before.validator';
import { AccountStatus } from '../../domain/enums/account-status.enum';
import { LockReason } from '../../domain/enums/lock-reason.enum';
import type { AccountSort } from '../ports/account.repository';

const SORTS: AccountSort[] = [
  'createdAt',
  '-createdAt',
  'fullName',
  '-fullName',
];

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ListAccountsDto extends AdminPaginationDto {
  @ApiPropertyOptional({ description: 'Part of a name, or a whole email' })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;

  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @ApiPropertyOptional({ description: 'Inclusive ISO date and time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  @IsBefore('joinedTo')
  joinedFrom?: Date;

  @ApiPropertyOptional({ description: 'Exclusive ISO date and time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  joinedTo?: Date;

  @ApiPropertyOptional({ enum: SORTS, default: '-createdAt' })
  @IsOptional()
  @IsIn(SORTS)
  sort: AccountSort = '-createdAt';
}

export class UpdateAccountDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @Transform(trimString)
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  @Length(1, 100)
  fullName?: string;

  @ApiPropertyOptional()
  @ValidateIf((_dto, value) => value !== undefined)
  @IsBoolean()
  removeAvatar?: boolean;
}

export class LockAccountDto {
  @ApiProperty({ enum: LockReason })
  @IsEnum(LockReason)
  reason: LockReason;
}
