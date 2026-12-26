import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { Permission } from '../../../../shared/constants/enums';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import { CreatedEntityResponseDto } from '../../../../shared/presentation/dtos/created-entity.response.dto';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { ExportAdminWordsQuery } from '../../application/commands/admin-word-import.handlers';
import { BulkDeleteWordsCommand } from '../../application/commands/bulk-delete-words.command';
import { CreateWordCommand } from '../../application/commands/create-word.command';
import { SetWordLevelCommand } from '../../application/commands/set-word-level.command';
import { UpdateWordCommand } from '../../application/commands/update-word.command';
import {
  AdminWordFilterDto,
  ListAdminWordsDto,
  toWordSelection,
} from '../../application/dtos/admin-word-filter.dto';
import {
  BulkDeleteWordsDto,
  BulkWordImpactDto,
  SetWordLevelDto,
} from '../../application/dtos/bulk-word.dto';
import {
  SaveWordDto,
  UpdateWordDto,
} from '../../application/dtos/save-word.dto';
import { GetAdminWordQuery } from '../../application/queries/get-admin-word.query';
import { GetBulkWordImpactQuery } from '../../application/queries/get-bulk-word-impact.query';
import { GetWordImpactQuery } from '../../application/queries/get-word-impact.query';
import { ListAdminWordsQuery } from '../../application/queries/list-admin-words.query';
import {
  AdminWordDetailResponseDto,
  AdminWordListResponseDto,
  WordDeleteImpactResponseDto,
  WordVersionResponseDto,
} from '../../application/responses/admin-word.response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/vocabulary/words')
export class AdminWordController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermissions(Permission.VOCABULARY_READ)
  @ApiOperation({ summary: 'List words to curate' })
  @ApiResponse({ status: 200, type: AdminWordListResponseDto })
  async list(
    @Query() page: ListAdminWordsDto,
  ): Promise<AdminWordListResponseDto> {
    return this.queryBus.execute<ListAdminWordsQuery, AdminWordListResponseDto>(
      new ListAdminWordsQuery(page),
    );
  }

  @Get('export')
  @RequirePermissions(Permission.VOCABULARY_EXPORT)
  @ApiOperation({ summary: 'Export filtered vocabulary words as CSV' })
  @ApiResponse({ status: 200, description: 'UTF-8 CSV file with BOM.' })
  async exportCsv(
    @Query() filter: AdminWordFilterDto,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const csv = await this.queryBus.execute<ExportAdminWordsQuery, string>(
      new ExportAdminWordsQuery(filter),
    );
    await reply
      .type('text/csv; charset=utf-8')
      .header(
        'Content-Disposition',
        'attachment; filename="vocabulary-words.csv"',
      )
      .send(csv);
  }

  @Get(':id')
  @RequirePermissions(Permission.VOCABULARY_READ)
  @ApiOperation({ summary: 'Get everything about one word' })
  @ApiResponse({ status: 200, type: AdminWordDetailResponseDto })
  async get(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<AdminWordDetailResponseDto> {
    return this.queryBus.execute<GetAdminWordQuery, AdminWordDetailResponseDto>(
      new GetAdminWordQuery(id),
    );
  }

  @Post()
  @RequirePermissions(Permission.VOCABULARY_CREATE)
  @ApiOperation({ summary: 'Add a word' })
  @ApiResponse({ status: 201, type: CreatedEntityResponseDto })
  async create(@Body() input: SaveWordDto): Promise<CreatedEntityResponseDto> {
    return new CreatedEntityResponseDto(
      await this.commandBus.execute<CreateWordCommand, string>(
        new CreateWordCommand(input),
      ),
    );
  }

  @Post('bulk-level')
  @RequirePermissions(Permission.VOCABULARY_UPDATE)
  @ApiOperation({ summary: 'Set the level of many words, all or none' })
  @ApiResponse({ status: 201, type: BulkResultResponseDto })
  async setLevel(
    @Body() { selection, cefrLevel }: SetWordLevelDto,
  ): Promise<BulkResultResponseDto> {
    return this.commandBus.execute<SetWordLevelCommand, BulkResultResponseDto>(
      new SetWordLevelCommand(toWordSelection(selection), cefrLevel),
    );
  }

  @Post('bulk-impact')
  @RequirePermissions(Permission.VOCABULARY_DELETE)
  @ApiOperation({ summary: 'Count what deleting many words affects' })
  @ApiResponse({ status: 201, type: WordDeleteImpactResponseDto })
  async getBulkImpact(
    @Body() { ids }: BulkWordImpactDto,
  ): Promise<WordDeleteImpactResponseDto> {
    return this.queryBus.execute<
      GetBulkWordImpactQuery,
      WordDeleteImpactResponseDto
    >(new GetBulkWordImpactQuery(ids));
  }

  @Post('bulk-delete')
  @RequirePermissions(Permission.VOCABULARY_DELETE)
  @ApiOperation({ summary: 'Delete up to 100 words, checking learner impact' })
  @ApiResponse({ status: 201, type: BulkResultResponseDto })
  async bulkDelete(
    @Body() { ids, expectedLearners }: BulkDeleteWordsDto,
  ): Promise<BulkResultResponseDto> {
    return this.commandBus.execute<
      BulkDeleteWordsCommand,
      BulkResultResponseDto
    >(new BulkDeleteWordsCommand(ids, expectedLearners));
  }

  @Get(':id/impact')
  @RequirePermissions(Permission.VOCABULARY_DELETE)
  @ApiOperation({ summary: 'Count what deleting one word affects' })
  @ApiResponse({ status: 200, type: WordDeleteImpactResponseDto })
  async getImpact(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<WordDeleteImpactResponseDto> {
    return this.queryBus.execute<
      GetWordImpactQuery,
      WordDeleteImpactResponseDto
    >(new GetWordImpactQuery(id));
  }

  @Put(':id')
  @RequirePermissions(Permission.VOCABULARY_UPDATE)
  @ApiOperation({ summary: 'Edit a word, its definitions and its examples' })
  @ApiResponse({ status: 200, type: WordVersionResponseDto })
  async update(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { version, ...input }: UpdateWordDto,
  ): Promise<WordVersionResponseDto> {
    return {
      version: await this.commandBus.execute<UpdateWordCommand, number>(
        new UpdateWordCommand(id, version, input),
      ),
    };
  }
}
