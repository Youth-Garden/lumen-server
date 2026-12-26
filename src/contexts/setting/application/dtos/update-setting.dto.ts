import { ApiProperty } from '@nestjs/swagger';
import { Allow } from 'class-validator';

export class UpdateSettingDto {
  @ApiProperty({ nullable: true })
  @Allow()
  value: unknown;
}
