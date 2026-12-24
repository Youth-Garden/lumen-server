import { ApiProperty } from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import type { I18nString } from '../../../../shared/domain/types/translation.type';

export class MyRoleResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ type: Object })
  name: I18nString;
}

export class MyAccessResponseDto {
  @ApiProperty()
  isAdmin: boolean;

  @ApiProperty({ type: [MyRoleResponseDto] })
  roles: MyRoleResponseDto[];

  @ApiProperty({ enum: Permission, isArray: true })
  permissions: Permission[];
}
