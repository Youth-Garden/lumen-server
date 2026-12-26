import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateProfileDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @Transform(trimString)
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  @Length(1, 100)
  fullName?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 2048,
    description: 'Send null to remove the avatar',
  })
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  avatarUrl?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '+84901234567',
    description: 'Send null to remove the phone number',
  })
  @Transform(trimString)
  @IsOptional()
  @Matches(/^\+?\d{8,15}$/, {
    message: 'phone must contain 8 to 15 digits with an optional leading +',
  })
  phone?: string | null;
}
