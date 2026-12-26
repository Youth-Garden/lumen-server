import { ApiProperty } from '@nestjs/swagger';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { TimeZoneMode } from '../../domain/enums/time-zone-mode.enum';
import { User } from '../../domain/entities/user.entity';

export class UserResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ required: false, nullable: true })
  fullName: string | null;

  @ApiProperty({ required: false, nullable: true })
  avatarUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone: string | null;

  @ApiProperty({ required: false })
  createdAt: Date;

  @ApiProperty({ example: 'Asia/Ho_Chi_Minh' })
  timeZone: string;

  @ApiProperty({ enum: TimeZoneMode })
  timeZoneMode: TimeZoneMode;

  @ApiProperty({ enum: Locale, example: Locale.VI })
  language: Locale;

  constructor(user: User) {
    this.id = user.id;
    this.email = user.email;
    this.fullName = user.fullName;
    this.avatarUrl = user.avatarUrl;
    this.phone = user.phone;
    this.createdAt = user.createdAt;
    this.timeZone = user.timeZone;
    this.timeZoneMode = user.timeZoneMode;
    this.language = user.language;
  }
}
