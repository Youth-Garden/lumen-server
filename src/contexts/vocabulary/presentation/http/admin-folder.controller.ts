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
import { Permission } from '../../../../shared/constants/enums';
import {
  Locale,
  type I18nString,
} from '../../../../shared/domain/types/translation.type';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import { CreatedEntityResponseDto } from '../../../../shared/presentation/dtos/created-entity.response.dto';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import {
  AddFolderWordsCommand,
  CreateAdminFolderCommand,
  CreateAdminTopicCommand,
  DeleteAdminFolderCommand,
  DeleteAdminTopicCommand,
  MoveFolderWordsCommand,
  RemoveFolderWordsCommand,
  ReorderTopicsCommand,
  UpdateAdminFolderCommand,
  UpdateAdminTopicCommand,
} from '../../application/commands/admin-folder.commands';
import {
  AddFolderWordsDto,
  ListAdminFoldersDto,
  MoveFolderWordsDto,
  RemoveFolderWordsDto,
  ReorderTopicsDto,
  SaveAdminFolderDto,
  SaveAdminTopicDto,
  UpdateAdminFolderDto,
  UpdateAdminTopicDto,
} from '../../application/dtos/admin-folder.dto';
import { toWordSelection } from '../../application/dtos/admin-word-filter.dto';
import {
  GetAdminFolderQuery,
  GetFolderImpactQuery,
  ListAdminFoldersQuery,
} from '../../application/queries/admin-folder.queries';
import {
  AdminFolderDetailResponseDto,
  AdminFolderListResponseDto,
  FolderDeleteImpactResponseDto,
} from '../../application/responses/admin-folder.response.dto';
import { WordVersionResponseDto } from '../../application/responses/admin-word.response.dto';

const toBilingual = (value: { en: string; vi: string }): I18nString => ({
  [Locale.EN]: value.en,
  [Locale.VI]: value.vi,
});

const toOptionalBilingual = (
  value: { en?: string; vi?: string } | null | undefined,
): I18nString | null => {
  if (!value) return null;
  const result: I18nString = {};
  if (value.en !== undefined) result[Locale.EN] = value.en;
  if (value.vi !== undefined) result[Locale.VI] = value.vi;
  return result;
};

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/vocabulary')
export class AdminFolderController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('folders')
  @RequirePermissions(Permission.FOLDER_READ)
  @ApiOperation({ summary: 'List system folders' })
  @ApiResponse({ status: 200, type: AdminFolderListResponseDto })
  listFolders(
    @Query() filter: ListAdminFoldersDto,
  ): Promise<AdminFolderListResponseDto> {
    return this.queryBus.execute<
      ListAdminFoldersQuery,
      AdminFolderListResponseDto
    >(new ListAdminFoldersQuery(filter));
  }

  @Get('folders/:id')
  @RequirePermissions(Permission.FOLDER_READ)
  @ApiOperation({ summary: 'Get system folder detail and topics' })
  @ApiResponse({ status: 200, type: AdminFolderDetailResponseDto })
  getFolder(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<AdminFolderDetailResponseDto> {
    return this.queryBus.execute<
      GetAdminFolderQuery,
      AdminFolderDetailResponseDto
    >(new GetAdminFolderQuery(id));
  }

  @Post('folders')
  @RequirePermissions(Permission.FOLDER_CREATE)
  @ApiOperation({ summary: 'Create a system folder' })
  @ApiResponse({ status: 201, type: CreatedEntityResponseDto })
  async createFolder(
    @Body() dto: SaveAdminFolderDto,
  ): Promise<CreatedEntityResponseDto> {
    return new CreatedEntityResponseDto(
      await this.commandBus.execute<CreateAdminFolderCommand, string>(
        new CreateAdminFolderCommand({
          name: toBilingual(dto.name),
          description: toOptionalBilingual(dto.description),
          category: toBilingual(dto.category),
          imageUrl: dto.imageUrl ?? null,
        }),
      ),
    );
  }

  @Put('folders/:id')
  @RequirePermissions(Permission.FOLDER_UPDATE)
  @ApiOperation({ summary: 'Update a system folder' })
  @ApiResponse({ status: 200, type: WordVersionResponseDto })
  async updateFolder(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { version, ...dto }: UpdateAdminFolderDto,
  ): Promise<WordVersionResponseDto> {
    return {
      version: await this.commandBus.execute<UpdateAdminFolderCommand, number>(
        new UpdateAdminFolderCommand(id, version, {
          name: toBilingual(dto.name),
          description: toOptionalBilingual(dto.description),
          category: toBilingual(dto.category),
          imageUrl: dto.imageUrl ?? null,
        }),
      ),
    };
  }

  @Get('folders/:id/impact')
  @RequirePermissions(Permission.FOLDER_DELETE)
  @ApiOperation({ summary: 'Count what deleting a system folder affects' })
  @ApiResponse({ status: 200, type: FolderDeleteImpactResponseDto })
  getFolderImpact(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<FolderDeleteImpactResponseDto> {
    return this.queryBus.execute<
      GetFolderImpactQuery,
      FolderDeleteImpactResponseDto
    >(new GetFolderImpactQuery(id));
  }

  @Delete('folders/:id')
  @RequirePermissions(Permission.FOLDER_DELETE)
  @ApiOperation({ summary: 'Delete a system folder' })
  @ApiResponse({ status: 200 })
  async deleteFolder(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    await this.commandBus.execute(new DeleteAdminFolderCommand(id));
  }

  @Post('folders/:id/words')
  @RequirePermissions(Permission.FOLDER_UPDATE)
  @ApiOperation({ summary: 'Add words to a system folder' })
  @ApiResponse({ status: 201, type: BulkResultResponseDto })
  addWords(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { selection, topicId }: AddFolderWordsDto,
  ): Promise<BulkResultResponseDto> {
    return this.commandBus.execute<
      AddFolderWordsCommand,
      BulkResultResponseDto
    >(new AddFolderWordsCommand(id, toWordSelection(selection), topicId));
  }

  @Post('folders/:id/words/bulk-remove')
  @RequirePermissions(Permission.FOLDER_UPDATE)
  @ApiOperation({ summary: 'Remove words from a system folder' })
  @ApiResponse({ status: 201, type: BulkResultResponseDto })
  removeWords(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { selection }: RemoveFolderWordsDto,
  ): Promise<BulkResultResponseDto> {
    return this.commandBus.execute<
      RemoveFolderWordsCommand,
      BulkResultResponseDto
    >(new RemoveFolderWordsCommand(id, toWordSelection(selection)));
  }

  @Post('folders/:id/words/bulk-move')
  @RequirePermissions(Permission.TOPIC_UPDATE)
  @ApiOperation({ summary: 'Move words in a folder to another topic' })
  @ApiResponse({ status: 201, type: BulkResultResponseDto })
  moveWords(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { selection, topicId }: MoveFolderWordsDto,
  ): Promise<BulkResultResponseDto> {
    return this.commandBus.execute<
      MoveFolderWordsCommand,
      BulkResultResponseDto
    >(new MoveFolderWordsCommand(id, toWordSelection(selection), topicId));
  }

  @Post('folders/:id/topics')
  @RequirePermissions(Permission.TOPIC_CREATE)
  @ApiOperation({ summary: 'Create a topic in a system folder' })
  @ApiResponse({ status: 201, type: CreatedEntityResponseDto })
  async createTopic(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: SaveAdminTopicDto,
  ): Promise<CreatedEntityResponseDto> {
    return new CreatedEntityResponseDto(
      await this.commandBus.execute<CreateAdminTopicCommand, string>(
        new CreateAdminTopicCommand(id, {
          name: toBilingual(dto.name),
          imageUrl: dto.imageUrl ?? null,
        }),
      ),
    );
  }

  @Put('folders/:id/topic-order')
  @RequirePermissions(Permission.TOPIC_UPDATE)
  @ApiOperation({ summary: 'Reorder topics in a system folder' })
  @ApiResponse({ status: 200 })
  async reorderTopics(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { topicIds }: ReorderTopicsDto,
  ): Promise<void> {
    await this.commandBus.execute(new ReorderTopicsCommand(id, topicIds));
  }

  @Put('topics/:id')
  @RequirePermissions(Permission.TOPIC_UPDATE)
  @ApiOperation({ summary: 'Update a topic' })
  @ApiResponse({ status: 200, type: WordVersionResponseDto })
  async updateTopic(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { version, ...dto }: UpdateAdminTopicDto,
  ): Promise<WordVersionResponseDto> {
    return {
      version: await this.commandBus.execute<UpdateAdminTopicCommand, number>(
        new UpdateAdminTopicCommand(id, version, {
          name: toBilingual(dto.name),
          imageUrl: dto.imageUrl ?? null,
        }),
      ),
    };
  }

  @Delete('topics/:id')
  @RequirePermissions(Permission.TOPIC_DELETE)
  @ApiOperation({ summary: 'Delete a topic' })
  @ApiResponse({ status: 200 })
  async deleteTopic(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    await this.commandBus.execute(new DeleteAdminTopicCommand(id));
  }
}
