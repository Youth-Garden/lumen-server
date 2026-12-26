import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { MaterialEx } from '../../domain/exceptions/material.exception';
import { MATERIAL_QUERY_REPOSITORY } from '../ports/material-query.repository';
import type { IMaterialQueryRepository } from '../ports/material-query.repository';
import { MaterialResponseDto } from '../responses/material.response.dto';
import { GetMaterialQuery } from './get-material.query';

@QueryHandler(GetMaterialQuery)
export class GetMaterialHandler implements IQueryHandler<
  GetMaterialQuery,
  MaterialResponseDto
> {
  constructor(
    @Inject(MATERIAL_QUERY_REPOSITORY)
    private readonly materialQueryRepository: IMaterialQueryRepository,
  ) {}

  async execute(query: GetMaterialQuery): Promise<MaterialResponseDto> {
    const material = await this.materialQueryRepository.findById(
      query.userId,
      query.materialId,
    );
    if (!material) throw new AppException(MaterialEx.MaterialNotFound);
    return material;
  }
}
