import { ApiProperty } from '@nestjs/swagger';

export class BulkResultResponseDto {
  @ApiProperty()
  changed: number;

  @ApiProperty()
  unchanged: number;
}
