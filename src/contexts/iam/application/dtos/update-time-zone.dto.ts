import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsTimeZone, Matches, MaxLength } from 'class-validator';
import { TimeZoneMode } from '../../domain/enums/time-zone-mode.enum';

export class UpdateTimeZoneDto {
  @ApiProperty({
    example: 'Asia/Ho_Chi_Minh',
    maxLength: 64,
    description: 'IANA name; offsets such as +07:00 are refused',
  })
  @MaxLength(64)
  @Matches(/^[A-Za-z]/, { message: 'timeZone must be an IANA name' })
  @IsTimeZone()
  timeZone: string;

  @ApiProperty({ enum: TimeZoneMode })
  @IsEnum(TimeZoneMode)
  mode: TimeZoneMode;
}
