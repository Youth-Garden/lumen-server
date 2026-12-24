import { ApiProperty } from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';

export class PermissionGroupResponseDto {
  @ApiProperty({ example: 'vocabulary' })
  group: string;

  @ApiProperty({ enum: Permission, isArray: true })
  permissions: Permission[];
}

export class RoleResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: String, nullable: true })
  code: string | null;

  @ApiProperty({ example: { en: 'Content', vi: 'Nội dung' } })
  name: I18nString;

  @ApiProperty({ type: Object, nullable: true })
  description: I18nString | null;

  @ApiProperty({ description: 'True for the admin role' })
  isProtected: boolean;

  @ApiProperty({ enum: Permission, isArray: true })
  permissions: Permission[];

  @ApiProperty()
  memberCount: number;

  @ApiProperty()
  version: number;

  @ApiProperty()
  updatedAt: Date;
}

export class StaffRoleDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: { en: 'Content', vi: 'Nội dung' } })
  name: I18nString;
}

export class StaffMemberResponseDto {
  @ApiProperty()
  userId: string;

  @ApiProperty({ type: String, nullable: true })
  fullName: string | null;

  @ApiProperty()
  email: string;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl: string | null;

  @ApiProperty()
  isLocked: boolean;

  @ApiProperty({ type: [StaffRoleDto] })
  roles: StaffRoleDto[];
}

export class StaffListResponseDto extends PaginatedResponseDto<StaffMemberResponseDto> {
  @ApiProperty({ type: [StaffMemberResponseDto] })
  declare items: StaffMemberResponseDto[];
}
