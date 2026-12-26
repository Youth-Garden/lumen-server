import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { Locale } from '../../../../shared/domain/types/translation.type';

export class UpdateLanguageDto {
  @ApiProperty({ enum: Locale, example: Locale.VI })
  @IsEnum(Locale)
  language: Locale;
}
