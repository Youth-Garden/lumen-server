import { ApiProperty } from '@nestjs/swagger';

export class ReminderSettingsResponseDto {
  @ApiProperty()
  inAppEnabled: boolean;

  @ApiProperty()
  emailEnabled: boolean;

  @ApiProperty()
  localTime: string;

  @ApiProperty()
  weekdays: number[];

  @ApiProperty()
  isEmailPaused: boolean;
}
