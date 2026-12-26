import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { SubmitDictationCommand } from '../../application/commands/submit-dictation.command';
import { ListMaterialsDto } from '../../application/dtos/list-materials.dto';
import { SubmitDictationDto } from '../../application/dtos/submit-dictation.dto';
import { GetMaterialQuery } from '../../application/queries/get-material.query';
import { ListMaterialsQuery } from '../../application/queries/list-materials.query';
import { DictationResultResponseDto } from '../../application/responses/dictation-result.response.dto';
import {
  MaterialListResponseDto,
  MaterialResponseDto,
} from '../../application/responses/material.response.dto';

@ApiTags('Materials')
@Controller('materials')
export class MaterialController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @SignedIn()
  @ApiOperation({ summary: 'List the lessons by level' })
  @ApiResponse({ status: 200, type: MaterialListResponseDto })
  async listMaterials(
    @CurrentUser() userId: string,
    @Query() { type, level, page, limit }: ListMaterialsDto,
  ): Promise<MaterialListResponseDto> {
    return this.queryBus.execute<ListMaterialsQuery, MaterialListResponseDto>(
      new ListMaterialsQuery(userId, { type, level }, page, limit),
    );
  }

  @Get(':id')
  @SignedIn()
  @ApiOperation({ summary: 'Get a lesson without its answers' })
  @ApiResponse({ status: 200, type: MaterialResponseDto })
  @ApiResponse({ status: 404, description: 'There is no such lesson.' })
  async getMaterial(
    @CurrentUser() userId: string,
    @Param('id', createUuidParamPipe('id')) materialId: string,
  ): Promise<MaterialResponseDto> {
    return this.queryBus.execute<GetMaterialQuery, MaterialResponseDto>(
      new GetMaterialQuery(userId, materialId),
    );
  }

  @Post('dictation')
  @SignedIn()
  @ApiOperation({ summary: 'Score a dictation lesson' })
  @ApiResponse({ status: 201, type: DictationResultResponseDto })
  @ApiResponse({ status: 404, description: 'Unknown lesson or sentence.' })
  async submitDictation(
    @CurrentUser() userId: string,
    @Body() dto: SubmitDictationDto,
  ): Promise<DictationResultResponseDto> {
    return this.commandBus.execute<
      SubmitDictationCommand,
      DictationResultResponseDto
    >(new SubmitDictationCommand(userId, dto.materialId, dto.answers));
  }
}
