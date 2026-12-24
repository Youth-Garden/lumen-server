import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { MATERIAL_QUERY_REPOSITORY } from '../ports/material-query.repository';
import type { IMaterialQueryRepository } from '../ports/material-query.repository';
import { MaterialListResponseDto } from '../responses/material.response.dto';
import { ListMaterialsQuery } from './list-materials.query';

@QueryHandler(ListMaterialsQuery)
export class ListMaterialsHandler implements IQueryHandler<
  ListMaterialsQuery,
  MaterialListResponseDto
> {
  constructor(
    @Inject(MATERIAL_QUERY_REPOSITORY)
    private readonly materialQueryRepository: IMaterialQueryRepository,
  ) {}

  async execute(query: ListMaterialsQuery): Promise<MaterialListResponseDto> {
    return this.materialQueryRepository.findAll(
      query.userId,
      query.filter,
      query.page,
      query.limit,
    );
  }
}
