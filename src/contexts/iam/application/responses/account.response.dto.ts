import { ApiProperty } from '@nestjs/swagger';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { AuthProvider } from '../../domain/enums/auth-provider.enum';

export class AccountResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: String, nullable: true })
  fullName: string | null;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl: string | null;

  @ApiProperty({ example: 'h***@gmail.com' })
  maskedEmail: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  isLocked: boolean;

  @ApiProperty({ description: 'True for a person who has a role' })
  isStaff: boolean;
}

export class AccountListResponseDto extends PaginatedResponseDto<AccountResponseDto> {
  @ApiProperty({ type: [AccountResponseDto] })
  declare items: AccountResponseDto[];
}

export class AccountDetailResponseDto extends AccountResponseDto {
  @ApiProperty({ enum: AuthProvider })
  authProvider: AuthProvider;

  @ApiProperty({ example: 'Asia/Ho_Chi_Minh' })
  timeZone: string;

  @ApiProperty({ type: Date, nullable: true })
  lockedAt: Date | null;

  @ApiProperty({ type: String, nullable: true })
  lockedReason: string | null;
}

export class AccountContactResponseDto {
  @ApiProperty()
  email: string;

  @ApiProperty({ type: String, nullable: true })
  phone: string | null;
}
