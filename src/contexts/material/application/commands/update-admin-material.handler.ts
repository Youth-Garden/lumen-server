import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import {
  ADMIN_MATERIAL_REPOSITORY,
  type IAdminMaterialRepository,
} from '../ports/admin-material.repository';
import { AdminMaterialVersionResponseDto } from '../responses/admin-material.response.dto';
import { UpdateAdminMaterialCommand } from './update-admin-material.command';

@CommandHandler(UpdateAdminMaterialCommand)
export class UpdateAdminMaterialHandler implements ICommandHandler<
  UpdateAdminMaterialCommand,
  AdminMaterialVersionResponseDto
> {
  constructor(
    @Inject(ADMIN_MATERIAL_REPOSITORY)
    private readonly repository: IAdminMaterialRepository,
  ) {}

  async execute({
    input,
  }: UpdateAdminMaterialCommand): Promise<AdminMaterialVersionResponseDto> {
    const version = await this.repository.update(input);
    return new AdminMaterialVersionResponseDto(version);
  }
}
