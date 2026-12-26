import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import {
  Locale,
  type I18nString,
} from '../../../../shared/domain/types/translation.type';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { UpdateAdminMaterialCommand } from '../../application/commands/update-admin-material.command';
import {
  AdminMaterialI18nDto,
  ListAdminMaterialsDto,
  UpdateAdminMaterialDto,
} from '../../application/dtos/admin-material.dto';
import { GetAdminMaterialQuery } from '../../application/queries/get-admin-material.query';
import { ListAdminMaterialsQuery } from '../../application/queries/list-admin-materials.query';
import {
  AdminMaterialDetailResponseDto,
  AdminMaterialListResponseDto,
  AdminMaterialVersionResponseDto,
} from '../../application/responses/admin-material.response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/materials')
export class AdminMaterialController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @RequirePermissions(Permission.MATERIAL_READ)
  @ApiOperation({ summary: 'List dictation lessons for review and editing' })
  @ApiResponse({ status: 200, type: AdminMaterialListResponseDto })
  async list(
    @Query()
    {
      search,
      level,
      status,
      sort,
      sortOrder,
      page,
      limit,
    }: ListAdminMaterialsDto,
  ): Promise<AdminMaterialListResponseDto> {
    return this.queryBus.execute<
      ListAdminMaterialsQuery,
      AdminMaterialListResponseDto
    >(
      new ListAdminMaterialsQuery(
        { search, level, status, sort, sortOrder },
        page,
        limit,
      ),
    );
  }

  @Get(':id')
  @RequirePermissions(Permission.MATERIAL_READ)
  @ApiOperation({
    summary: 'Get one dictation lesson with its sources and sentences',
  })
  @ApiResponse({ status: 200, type: AdminMaterialDetailResponseDto })
  @ApiResponse({ status: 404, description: 'There is no such lesson.' })
  async get(
    @Param('id', createUuidParamPipe('id')) materialId: string,
  ): Promise<AdminMaterialDetailResponseDto> {
    return this.queryBus.execute<
      GetAdminMaterialQuery,
      AdminMaterialDetailResponseDto
    >(new GetAdminMaterialQuery(materialId));
  }

  @Put(':id')
  @RequirePermissions(Permission.MATERIAL_UPDATE)
  @ApiOperation({
    summary: 'Update lesson translations and optionally approve the lesson',
  })
  @ApiResponse({ status: 200, type: AdminMaterialVersionResponseDto })
  @ApiResponse({ status: 404, description: 'Unknown lesson or sentence.' })
  @ApiResponse({ status: 409, description: 'Version conflict.' })
  async update(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) materialId: string,
    @Body() dto: UpdateAdminMaterialDto,
  ): Promise<AdminMaterialVersionResponseDto> {
    return this.commandBus.execute<
      UpdateAdminMaterialCommand,
      AdminMaterialVersionResponseDto
    >(
      new UpdateAdminMaterialCommand({
        callerId,
        materialId,
        version: dto.version,
        title: dto.title !== undefined ? toI18nPatch(dto.title) : undefined,
        description:
          dto.description === undefined
            ? undefined
            : dto.description === null
              ? null
              : toI18nPatch(dto.description),
        sentences: dto.sentences,
        approve: dto.approve,
      }),
    );
  }
}

function toI18nPatch(value: AdminMaterialI18nDto): I18nString {
  return {
    ...(value.en !== undefined && { [Locale.EN]: value.en }),
    ...(value.vi !== undefined && { [Locale.VI]: value.vi }),
  };
}
