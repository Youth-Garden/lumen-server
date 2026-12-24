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
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { Public } from '../../../../shared/presentation/decorators/public.decorator';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { Permission } from '../../../../shared/constants/enums';
import { CreatedEntityResponseDto } from '../../../../shared/presentation/dtos/created-entity.response.dto';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { CreateFlashcardCommand } from '../../application/commands/create-flashcard.command';
import { CreateFolderCommand } from '../../application/commands/create-folder.command';
import { CreateVocabularyWordCommand } from '../../application/commands/create-vocabulary-word.command';
import { DeleteFlashcardCommand } from '../../application/commands/delete-flashcard.command';
import { DeleteFolderCommand } from '../../application/commands/delete-folder.command';
import { DeleteVocabularyWordCommand } from '../../application/commands/delete-vocabulary-word.command';
import { UpdateFolderCommand } from '../../application/commands/update-folder.command';
import { UpdateVocabularyWordCommand } from '../../application/commands/update-vocabulary-word.command';
import { CreateVocabularyWordDto } from '../../application/dtos/create-vocabulary-word.dto';
import {
  CreateFlashcardDto,
  CreateFolderDto,
} from '../../application/dtos/folder-flashcard.dto';
import { ListFolderFlashcardsDto } from '../../application/dtos/list-folder-flashcards.dto';
import { ListTopicsDto } from '../../application/dtos/list-topics.dto';
import { ListWordsFilterDto } from '../../application/dtos/list-words-filter.dto';
import { UpdateFolderDto } from '../../application/dtos/update-folder.dto';
import { UpdateVocabularyWordDto } from '../../application/dtos/update-vocabulary-word.dto';
import { GetFolderByIdQuery } from '../../application/queries/get-folder-by-id.query';
import { GetVocabularyOverviewQuery } from '../../application/queries/get-vocabulary-overview.query';
import { GetVocabularyWordByIdQuery } from '../../application/queries/get-vocabulary-word-by-id.query';
import { ListAllTopicsQuery } from '../../application/queries/list-all-topics.query';
import { ListFolderFlashcardsQuery } from '../../application/queries/list-folder-flashcards.query';
import { ListFolderTopicsQuery } from '../../application/queries/list-folder-topics.query';
import { ListFoldersQuery } from '../../application/queries/list-folders.query';
import { ListWordsQuery } from '../../application/queries/list-words.query';
import { FolderTopicResponseDto } from '../../application/responses/folder-topic.response.dto';
import {
  FolderDetailResponseDto,
  FolderFlashcardsResponseDto,
  FolderResponseDto,
} from '../../application/responses/folder.response.dto';
import { VocabularyOverviewResponseDto } from '../../application/responses/vocabulary-overview.response.dto';
import { VocabularyWordResponseDto } from '../../application/responses/vocabulary-word.response.dto';
import { WordListResponseDto } from '../../application/responses/word-list.response.dto';

@ApiTags('Vocabulary')
@Controller('vocabulary/words')
export class VocabularyController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @RequirePermissions(Permission.VOCABULARY_CREATE)
  @ApiOperation({
    summary: 'Create a new vocabulary word',
    description:
      'Add a new word to the vocabulary bank. Includes phonetics, audio, CEFR level, definitions and example sentences.',
  })
  @ApiBody({ type: CreateVocabularyWordDto })
  @ApiResponse({
    status: 201,
    description: 'Word created successfully. Returns the new word ID.',
    type: CreatedEntityResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error in the request body.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized. Missing or invalid access token.',
  })
  async createWord(
    @Body() dto: CreateVocabularyWordDto,
  ): Promise<CreatedEntityResponseDto> {
    const id = await this.commandBus.execute<
      CreateVocabularyWordCommand,
      string
    >(
      new CreateVocabularyWordCommand(
        dto.term,
        dto.phonetic,
        dto.audioUrl,
        dto.cefrLevel,
        dto.definitions,
        dto.audioUsUrl,
        dto.audioUkUrl,
        dto.phoneticUs,
        dto.phoneticUk,
      ),
    );
    return new CreatedEntityResponseDto(id);
  }

  @Put(':id')
  @RequirePermissions(Permission.VOCABULARY_UPDATE)
  @ApiOperation({ summary: 'Update a vocabulary word' })
  @ApiParam({ name: 'id', description: 'The UUID of the word' })
  @ApiBody({ type: UpdateVocabularyWordDto })
  @ApiResponse({ status: 200, description: 'Word updated successfully.' })
  async updateWord(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: UpdateVocabularyWordDto,
  ): Promise<void> {
    await this.commandBus.execute(
      new UpdateVocabularyWordCommand(
        id,
        dto.term,
        dto.phonetic,
        dto.audioUrl,
        dto.cefrLevel,
        dto.definitions,
        dto.audioUsUrl,
        dto.audioUkUrl,
        dto.phoneticUs,
        dto.phoneticUk,
      ),
    );
  }

  @Delete(':id')
  @RequirePermissions(Permission.VOCABULARY_DELETE)
  @ApiOperation({ summary: 'Delete a vocabulary word' })
  @ApiParam({ name: 'id', description: 'The UUID of the word' })
  @ApiResponse({ status: 200, description: 'Word deleted successfully.' })
  async deleteWord(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    await this.commandBus.execute(new DeleteVocabularyWordCommand(id));
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List vocabulary words' })
  @ApiResponse({ type: WordListResponseDto, status: 200 })
  async listWords(
    @Query() filterDto: ListWordsFilterDto,
  ): Promise<WordListResponseDto> {
    return this.queryBus.execute<ListWordsQuery, WordListResponseDto>(
      new ListWordsQuery(
        filterDto.page,
        filterDto.limit,
        filterDto.search,
        filterDto.sortBy,
        filterDto.sortOrder,
        filterDto.cefrLevel,
        filterDto.partOfSpeech,
      ),
    );
  }

  @Get('folders')
  @SignedIn()
  @ApiOperation({ summary: 'List folders' })
  @ApiResponse({ type: [FolderResponseDto], status: 200 })
  async listFolders(
    @CurrentUser() userId: string,
  ): Promise<FolderResponseDto[]> {
    return this.queryBus.execute<ListFoldersQuery, FolderResponseDto[]>(
      new ListFoldersQuery(userId),
    );
  }

  @Get('folders/:id')
  @SignedIn()
  @ApiOperation({ summary: 'Get folder summary (no flashcards)' })
  @ApiResponse({ type: FolderDetailResponseDto, status: 200 })
  async getFolderById(
    @Param('id', createUuidParamPipe('id')) id: string,
    @CurrentUser() userId: string,
  ): Promise<FolderDetailResponseDto> {
    return this.queryBus.execute<GetFolderByIdQuery, FolderDetailResponseDto>(
      new GetFolderByIdQuery(id, userId),
    );
  }

  @Get('folders/:id/topics')
  @SignedIn()
  @ApiOperation({ summary: 'List topics in a folder with aggregate stats' })
  @ApiParam({ name: 'id', description: 'Folder UUID' })
  @ApiResponse({ type: [FolderTopicResponseDto], status: 200 })
  async listFolderTopics(
    @Param('id', createUuidParamPipe('id')) id: string,
    @CurrentUser() userId: string,
  ): Promise<FolderTopicResponseDto[]> {
    return this.queryBus.execute<
      ListFolderTopicsQuery,
      FolderTopicResponseDto[]
    >(new ListFolderTopicsQuery(id, userId));
  }

  @Get('topics')
  @SignedIn()
  @ApiOperation({
    summary: 'List all topics across folders or search topics with pagination',
  })
  @ApiResponse({ type: [FolderTopicResponseDto], status: 200 })
  async listAllTopics(
    @CurrentUser() userId: string,
    @Query() queryDto: ListTopicsDto,
  ): Promise<FolderTopicResponseDto[]> {
    return this.queryBus.execute<ListAllTopicsQuery, FolderTopicResponseDto[]>(
      new ListAllTopicsQuery(
        userId,
        queryDto.search,
        queryDto.page,
        queryDto.limit,
      ),
    );
  }

  @Get('folders/:id/words')
  @SignedIn()
  @ApiOperation({ summary: 'List flashcards in a folder, filtered by topic' })
  @ApiParam({ name: 'id', description: 'Folder UUID' })
  @ApiResponse({ type: FolderFlashcardsResponseDto, status: 200 })
  async listFolderFlashcards(
    @Param('id', createUuidParamPipe('id')) id: string,
    @CurrentUser() userId: string,
    @Query() queryDto: ListFolderFlashcardsDto,
  ): Promise<FolderFlashcardsResponseDto> {
    return this.queryBus.execute<
      ListFolderFlashcardsQuery,
      FolderFlashcardsResponseDto
    >(
      new ListFolderFlashcardsQuery(
        id,
        userId,
        queryDto.topic,
        queryDto.page,
        queryDto.limit,
      ),
    );
  }

  @Post('folders')
  @SignedIn()
  @ApiOperation({
    summary: 'Create a flashcard folder',
    description:
      'Create a new personal folder to organize flashcards. The folder is owned by the authenticated user.',
  })
  @ApiBody({ type: CreateFolderDto })
  @ApiResponse({
    status: 201,
    description: 'Folder created successfully. Returns the new folder ID.',
    type: CreatedEntityResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async createFolder(
    @Body() dto: CreateFolderDto,
    @CurrentUser() userId: string,
  ): Promise<CreatedEntityResponseDto> {
    const id = await this.commandBus.execute<CreateFolderCommand, string>(
      new CreateFolderCommand(
        { [Locale.EN]: dto.name },
        dto.description ? { [Locale.EN]: dto.description } : null,
        userId,
      ),
    );
    return new CreatedEntityResponseDto(id);
  }

  @Put('folders/:id')
  @SignedIn()
  @ApiOperation({ summary: 'Update a folder' })
  @ApiParam({ name: 'id', description: 'The UUID of the folder' })
  @ApiBody({ type: UpdateFolderDto })
  @ApiResponse({ status: 200, description: 'Folder updated successfully.' })
  @ApiResponse({ status: 403, description: 'Folder is read-only.' })
  @ApiResponse({ status: 404, description: 'Folder not found.' })
  async updateFolder(
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() dto: UpdateFolderDto,
    @CurrentUser() userId: string,
  ): Promise<void> {
    await this.commandBus.execute(
      new UpdateFolderCommand(
        id,
        userId,
        dto.name ? { [Locale.EN]: dto.name } : undefined,
        typeof dto.description === 'string'
          ? { [Locale.EN]: dto.description }
          : dto.description,
      ),
    );
  }

  @Delete('folders/:id')
  @SignedIn()
  @ApiOperation({ summary: 'Delete a folder' })
  @ApiParam({ name: 'id', description: 'The UUID of the folder' })
  @ApiResponse({ status: 200, description: 'Folder deleted successfully.' })
  @ApiResponse({ status: 403, description: 'Folder is read-only.' })
  @ApiResponse({ status: 404, description: 'Folder not found.' })
  async deleteFolder(
    @Param('id', createUuidParamPipe('id')) id: string,
    @CurrentUser() userId: string,
  ): Promise<void> {
    await this.commandBus.execute(new DeleteFolderCommand(id, userId));
  }

  @Post('flashcards')
  @SignedIn()
  @ApiOperation({
    summary: 'Add a flashcard to a folder',
    description: 'Link a vocabulary word to a folder as a flashcard.',
  })
  @ApiBody({ type: CreateFlashcardDto })
  @ApiResponse({
    status: 201,
    description:
      'Flashcard created successfully. Returns the new flashcard ID.',
    type: CreatedEntityResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'Folder is read-only.' })
  @ApiResponse({ status: 404, description: 'Folder or word not found.' })
  async createFlashcard(
    @Body() dto: CreateFlashcardDto,
    @CurrentUser() userId: string,
  ): Promise<CreatedEntityResponseDto> {
    const id = await this.commandBus.execute<CreateFlashcardCommand, string>(
      new CreateFlashcardCommand(dto.folderId, dto.wordId, userId),
    );
    return new CreatedEntityResponseDto(id);
  }

  @Delete('flashcards/:id')
  @SignedIn()
  @ApiOperation({ summary: 'Delete a flashcard' })
  @ApiParam({ name: 'id', description: 'The UUID of the flashcard' })
  @ApiResponse({ status: 200, description: 'Flashcard deleted successfully.' })
  @ApiResponse({ status: 403, description: 'Folder is read-only.' })
  @ApiResponse({ status: 404, description: 'Flashcard not found.' })
  async deleteFlashcard(
    @Param('id', createUuidParamPipe('id')) id: string,
    @CurrentUser() userId: string,
  ): Promise<void> {
    await this.commandBus.execute(new DeleteFlashcardCommand(id, userId));
  }

  @Get('overview')
  @SignedIn()
  @ApiOperation({ summary: 'Get vocabulary overview statistics' })
  @ApiResponse({
    status: 200,
    description: 'Vocabulary overview statistics retrieved successfully.',
    type: VocabularyOverviewResponseDto,
  })
  async getOverview(
    @CurrentUser() userId: string,
  ): Promise<VocabularyOverviewResponseDto> {
    return this.queryBus.execute<
      GetVocabularyOverviewQuery,
      VocabularyOverviewResponseDto
    >(new GetVocabularyOverviewQuery(userId));
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'Get a vocabulary word by ID',
    description:
      'Retrieve the full details of a single vocabulary word including definitions and examples. This endpoint is publicly accessible.',
  })
  @ApiParam({
    name: 'id',
    description: 'The UUID of the vocabulary word to retrieve.',
  })
  @ApiResponse({
    status: 200,
    description: 'Returns the full details of the vocabulary word.',
    type: VocabularyWordResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Word not found.' })
  async getWordById(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<VocabularyWordResponseDto> {
    return this.queryBus.execute<
      GetVocabularyWordByIdQuery,
      VocabularyWordResponseDto
    >(new GetVocabularyWordByIdQuery(id));
  }
}
