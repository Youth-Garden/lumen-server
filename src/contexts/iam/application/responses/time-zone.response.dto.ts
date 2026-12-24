import { ApiProperty } from '@nestjs/swagger';
import { TimeZoneMode } from '../../domain/enums/time-zone-mode.enum';

export class TimeZoneResponseDto {
  @ApiProperty({ example: 'Asia/Ho_Chi_Minh' })
  timeZone: string;

  @ApiProperty({ enum: TimeZoneMode })
  mode: TimeZoneMode;
}
