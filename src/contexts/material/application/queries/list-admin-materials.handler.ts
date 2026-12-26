import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  ADMIN_MATERIAL_REPOSITORY,
  type IAdminMaterialRepository,
} from '../ports/admin-material.repository';
import { AdminMaterialListResponseDto } from '../responses/admin-material.response.dto';
import { ListAdminMaterialsQuery } from './list-admin-materials.query';

@QueryHandler(ListAdminMaterialsQuery)
export class ListAdminMaterialsHandler implements IQueryHandler<
  ListAdminMaterialsQuery,
  AdminMaterialListResponseDto
> {
  constructor(
    @Inject(ADMIN_MATERIAL_REPOSITORY)
    private readonly repository: IAdminMaterialRepository,
  ) {}

  execute({
    filter,
    page,
    limit,
  }: ListAdminMaterialsQuery): Promise<AdminMaterialListResponseDto> {
    return this.repository.findAll(filter, page, limit);
  }
}
