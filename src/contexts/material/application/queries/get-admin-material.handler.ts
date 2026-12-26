import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { MaterialEx } from '../../domain/exceptions/material.exception';
import {
  ADMIN_MATERIAL_REPOSITORY,
  type IAdminMaterialRepository,
} from '../ports/admin-material.repository';
import { AdminMaterialDetailResponseDto } from '../responses/admin-material.response.dto';
import { GetAdminMaterialQuery } from './get-admin-material.query';

@QueryHandler(GetAdminMaterialQuery)
export class GetAdminMaterialHandler implements IQueryHandler<
  GetAdminMaterialQuery,
  AdminMaterialDetailResponseDto
> {
  constructor(
    @Inject(ADMIN_MATERIAL_REPOSITORY)
    private readonly repository: IAdminMaterialRepository,
  ) {}

  async execute({
    materialId,
  }: GetAdminMaterialQuery): Promise<AdminMaterialDetailResponseDto> {
    const material = await this.repository.findById(materialId);
    if (!material) throw new AppException(MaterialEx.MaterialNotFound);
    return material;
  }
}
