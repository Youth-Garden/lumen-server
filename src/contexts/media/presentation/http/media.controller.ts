import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { Permission } from '../../../../shared/constants/enums';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { DeleteMediaCommand } from '../../application/commands/delete-media.command';
import { UploadMediaCommand } from '../../application/commands/upload-media.command';
import { ListMediaDto } from '../../application/dtos/list-media.dto';
import { UploadMediaDto } from '../../application/dtos/upload-media.dto';
import { GetMediaQuery } from '../../application/queries/get-media.query';
import { ListMediaQuery } from '../../application/queries/list-media.query';
import {
  MediaAssetResponseDto,
  MediaDetailResponseDto,
  MediaListResponseDto,
} from '../../application/responses/media-asset.response.dto';
import { readMediaUpload } from './read-media-upload';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/media')
export class MediaController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermissions(Permission.MEDIA_READ)
  @ApiOperation({ summary: 'List the uploaded files' })
  @ApiResponse({ status: 200, type: MediaListResponseDto })
  async list(@Query() filter: ListMediaDto): Promise<MediaListResponseDto> {
    return this.queryBus.execute<ListMediaQuery, MediaListResponseDto>(
      new ListMediaQuery(filter),
    );
  }

  @Get(':id')
  @RequirePermissions(Permission.MEDIA_READ)
  @ApiOperation({ summary: 'Get a file and where it is used' })
  @ApiResponse({ status: 200, type: MediaDetailResponseDto })
  @ApiResponse({ status: 404, description: 'There is no such file.' })
  async get(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<MediaDetailResponseDto> {
    return this.queryBus.execute<GetMediaQuery, MediaDetailResponseDto>(
      new GetMediaQuery(id),
    );
  }

  @Post()
  @RequirePermissions(Permission.MEDIA_UPLOAD)
  @ApiOperation({ summary: 'Upload an image or an audio file' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: UploadMediaDto })
  @ApiResponse({ status: 201, type: MediaAssetResponseDto })
  @ApiResponse({ status: 400, description: 'The file is not accepted.' })
  @ApiResponse({ status: 413, description: 'The file is too large.' })
  @ApiResponse({ status: 502, description: 'The file could not be stored.' })
  async upload(@Req() request: FastifyRequest): Promise<MediaAssetResponseDto> {
    const { preset, fileName, content } = await readMediaUpload(request);
    return this.commandBus.execute<UploadMediaCommand, MediaAssetResponseDto>(
      new UploadMediaCommand(
        preset,
        fileName,
        content,
        request.user?.permissions ?? [],
      ),
    );
  }

  @Delete(':id')
  @RequirePermissions(Permission.MEDIA_DELETE)
  @ApiOperation({ summary: 'Delete a file that is not in use' })
  @ApiResponse({ status: 200, description: 'The file is deleted.' })
  @ApiResponse({ status: 404, description: 'There is no such file.' })
  @ApiResponse({ status: 409, description: 'The file is in use.' })
  async delete(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    await this.commandBus.execute<DeleteMediaCommand, void>(
      new DeleteMediaCommand(id),
    );
  }
}
