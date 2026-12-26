import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';

export class NotificationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  userId: string;

  @ApiProperty({ type: Object })
  title: I18nString;

  @ApiProperty({ type: Object })
  description: I18nString;

  @ApiProperty()
  isRead: boolean;

  @ApiPropertyOptional({ nullable: true })
  path: string | null;

  @ApiProperty()
  createdAt: Date;
}
