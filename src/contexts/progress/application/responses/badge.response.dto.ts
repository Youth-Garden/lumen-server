import { ApiProperty } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { BadgeMetric } from '../../domain/constants/badge.constants';

export class BadgeProgressDto {
  @ApiProperty({ enum: BadgeMetric })
  metric: BadgeMetric;

  @ApiProperty()
  current: number;

  @ApiProperty()
  target: number;
}

export class BadgeResponseDto {
  @ApiProperty()
  code: string;

  @ApiProperty({ type: Object })
  name: I18nString;

  @ApiProperty({ type: Object })
  description: I18nString;

  @ApiProperty()
  icon: string;

  @ApiProperty()
  unlocked: boolean;

  @ApiProperty({ type: BadgeProgressDto })
  progress: BadgeProgressDto;
}
