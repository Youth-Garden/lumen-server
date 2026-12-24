import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  Permission,
  PERMISSION_CATALOG,
} from '../../../../shared/constants/enums';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { CreatedEntityResponseDto } from '../../../../shared/presentation/dtos/created-entity.response.dto';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { AssignRoleCommand } from '../../application/commands/assign-role.command';
import { CreateRoleCommand } from '../../application/commands/create-role.command';
import { DeleteRoleCommand } from '../../application/commands/delete-role.command';
import { UnassignRoleCommand } from '../../application/commands/unassign-role.command';
import { UpdateRoleCommand } from '../../application/commands/update-role.command';
import {
  AssignRoleDto,
  ListStaffDto,
} from '../../application/dtos/role-assignment.dto';
import {
  CreateRoleDto,
  UpdateRoleDto,
} from '../../application/dtos/save-role.dto';
import { ListPermissionsQuery } from '../../application/queries/list-permissions.query';
import { ListRolesQuery } from '../../application/queries/list-roles.query';
import { ListStaffQuery } from '../../application/queries/list-staff.query';
import {
  PermissionGroupResponseDto,
  RoleResponseDto,
  StaffListResponseDto,
} from '../../application/responses/role.response.dto';
import type { RoleContent } from '../../domain/access-rules';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
export class RoleController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('permissions')
  @RequirePermissions(Permission.ROLE_READ)
  @ApiOperation({ summary: 'List every permission by group' })
  @ApiResponse({ status: 200, type: [PermissionGroupResponseDto] })
  async listPermissions(): Promise<PermissionGroupResponseDto[]> {
    return this.queryBus.execute<
      ListPermissionsQuery,
      PermissionGroupResponseDto[]
    >(new ListPermissionsQuery());
  }

  @Get('roles')
  @RequirePermissions(Permission.ROLE_READ)
  @ApiOperation({ summary: 'List roles, the admin role first' })
  @ApiResponse({ status: 200, type: [RoleResponseDto] })
  async listRoles(): Promise<RoleResponseDto[]> {
    return this.queryBus.execute<ListRolesQuery, RoleResponseDto[]>(
      new ListRolesQuery(),
    );
  }

  @Post('roles')
  @RequirePermissions(Permission.ROLE_CREATE)
  @ApiOperation({ summary: 'Create a role' })
  @ApiResponse({ status: 201, type: CreatedEntityResponseDto })
  @ApiResponse({ status: 409, description: 'Name taken or too many roles.' })
  async createRole(
    @CurrentUser() callerId: string,
    @Body() dto: CreateRoleDto,
  ): Promise<CreatedEntityResponseDto> {
    const id = await this.commandBus.execute<CreateRoleCommand, string>(
      new CreateRoleCommand(callerId, toContent(dto)),
    );
    return new CreatedEntityResponseDto(id);
  }

  @Put('roles/:id')
  @RequirePermissions(Permission.ROLE_UPDATE)
  @ApiOperation({ summary: 'Replace the content of a role' })
  @ApiResponse({ status: 200 })
  @ApiResponse({ status: 409, description: 'Name taken or changed by others.' })
  async updateRole(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: UpdateRoleDto,
  ): Promise<void> {
    await this.commandBus.execute<UpdateRoleCommand, void>(
      new UpdateRoleCommand(callerId, id, dto.version, toContent(dto)),
    );
  }

  @Delete('roles/:id')
  @RequirePermissions(Permission.ROLE_DELETE)
  @ApiOperation({ summary: 'Delete a role that nobody has' })
  @ApiResponse({ status: 200 })
  @ApiResponse({ status: 409, description: 'Someone has the role.' })
  async deleteRole(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    await this.commandBus.execute<DeleteRoleCommand, void>(
      new DeleteRoleCommand(callerId, id),
    );
  }

  @Get('role-assignments')
  @RequirePermissions(Permission.ROLE_READ)
  @ApiOperation({ summary: 'List people who have a role' })
  @ApiResponse({ status: 200, type: StaffListResponseDto })
  async listStaff(
    @Query() filter: ListStaffDto,
  ): Promise<StaffListResponseDto> {
    return this.queryBus.execute<ListStaffQuery, StaffListResponseDto>(
      new ListStaffQuery(filter),
    );
  }

  @Post('role-assignments')
  @RequirePermissions(Permission.ROLE_ASSIGN)
  @ApiOperation({ summary: 'Give a role to another person' })
  @ApiResponse({ status: 201 })
  async assignRole(
    @CurrentUser() callerId: string,
    @Body() dto: AssignRoleDto,
  ): Promise<void> {
    await this.commandBus.execute<AssignRoleCommand, void>(
      new AssignRoleCommand(callerId, dto.email, dto.roleId),
    );
  }

  @Delete('role-assignments/:userId/:roleId')
  @RequirePermissions(Permission.ROLE_ASSIGN)
  @ApiOperation({ summary: 'Take a role away from another person' })
  @ApiResponse({ status: 200 })
  @ApiResponse({ status: 409, description: 'The last active admin.' })
  async unassignRole(
    @CurrentUser() callerId: string,
    @Param('userId', createUuidParamPipe('userId')) userId: string,
    @Param('roleId', createUuidParamPipe('roleId')) roleId: string,
  ): Promise<void> {
    await this.commandBus.execute<UnassignRoleCommand, void>(
      new UnassignRoleCommand(callerId, userId, roleId),
    );
  }
}

function toContent({
  name,
  description,
  permissions,
}: CreateRoleDto): RoleContent {
  const texts: I18nString = {
    ...(description?.en && { en: description.en }),
    ...(description?.vi && { vi: description.vi }),
  };
  return {
    name: { en: name.en, vi: name.vi },
    description: Object.keys(texts).length > 0 ? texts : null,
    permissions: PERMISSION_CATALOG.filter((permission) =>
      permissions.includes(permission),
    ),
  };
}
