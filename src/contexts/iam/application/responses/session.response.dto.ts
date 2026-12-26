import { ApiProperty } from '@nestjs/swagger';

export class SessionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Mozilla/5.0 ...', type: String, nullable: true })
  userAgent: string | null;

  @ApiProperty()
  signedInAt: Date;

  @ApiProperty({ description: 'The last time this device refreshed its token' })
  lastUsedAt: Date;

  @ApiProperty()
  isCurrent: boolean;
}
