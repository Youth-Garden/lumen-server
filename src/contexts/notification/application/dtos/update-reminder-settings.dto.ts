import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class UpdateReminderSettingsDto {
  @ApiProperty()
  @IsBoolean()
  inAppEnabled: boolean;

  @ApiProperty()
  @IsBoolean()
  emailEnabled: boolean;

  @ApiProperty({ example: '20:30' })
  @Matches(/^([01]\d|2[0-3]):(00|30)$/)
  localTime: string;

  @ApiProperty({ example: [1, 3, 5] })
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  @ArrayUnique()
  weekdays: number[];
}
