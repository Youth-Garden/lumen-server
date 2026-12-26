import { Controller, Post, Req } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { Permission } from '../../../../shared/constants/enums';
import { AppException, CommonEx } from '../../../../shared/domain/exceptions';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import {
  CommitWordImportCommand,
  PreviewWordImportCommand,
} from '../../application/commands/admin-word-import.handlers';
import {
  ImportCommitResponseDto,
  ImportPreviewResponseDto,
} from '../../application/responses/admin-import.response.dto';
import { ImportTranslationOrigin } from '../../domain/word-csv';
import {
  readImportCommitUpload,
  readImportPreviewUpload,
} from './read-import-upload';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/vocabulary/imports')
export class AdminImportController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post('preview')
  @RequirePermissions(Permission.VOCABULARY_IMPORT)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Preview a CSV vocabulary import without writing' })
  @ApiResponse({ status: 201, type: ImportPreviewResponseDto })
  async preview(
    @Req() request: FastifyRequest,
  ): Promise<ImportPreviewResponseDto> {
    const { content } = await readImportPreviewUpload(request);
    return this.commandBus.execute<
      PreviewWordImportCommand,
      ImportPreviewResponseDto
    >(new PreviewWordImportCommand(content));
  }

  @Post()
  @RequirePermissions(Permission.VOCABULARY_IMPORT)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Import new vocabulary words from CSV' })
  @ApiResponse({ status: 201, type: ImportCommitResponseDto })
  async commit(
    @Req() request: FastifyRequest,
  ): Promise<ImportCommitResponseDto> {
    const upload = await readImportCommitUpload(request);
    const permissions = new Set(request.user?.permissions ?? []);
    if (
      upload.translationOrigin === ImportTranslationOrigin.HUMAN &&
      !permissions.has(Permission.VOCABULARY_REVIEW)
    ) {
      throw new AppException(CommonEx.Forbidden);
    }
    if (
      (upload.folderId || upload.topicId) &&
      !permissions.has(Permission.FOLDER_UPDATE)
    ) {
      throw new AppException(CommonEx.Forbidden);
    }
    return this.commandBus.execute<
      CommitWordImportCommand,
      ImportCommitResponseDto
    >(
      new CommitWordImportCommand(
        upload.content,
        upload.checksum,
        upload.translationOrigin,
        upload.folderId,
        upload.topicId,
      ),
    );
  }
}
