import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  ADMIN_FOLDER_REPOSITORY,
  type AdminFolderPageFilter,
  type IAdminFolderRepository,
} from '../ports/admin-folder.repository';
import {
  AdminFolderDetailResponseDto,
  AdminFolderListResponseDto,
  FolderDeleteImpactResponseDto,
} from '../responses/admin-folder.response.dto';

export class ListAdminFoldersQuery {
  constructor(public readonly filter: AdminFolderPageFilter) {}
}

export class GetAdminFolderQuery {
  constructor(public readonly id: string) {}
}

export class GetFolderImpactQuery {
  constructor(public readonly id: string) {}
}

@QueryHandler(ListAdminFoldersQuery)
export class ListAdminFoldersHandler implements IQueryHandler<
  ListAdminFoldersQuery,
  AdminFolderListResponseDto
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  async execute({
    filter,
  }: ListAdminFoldersQuery): Promise<AdminFolderListResponseDto> {
    const { items, total } = await this.folders.findPage(filter);
    return new AdminFolderListResponseDto(
      items,
      total,
      filter.page,
      filter.limit,
    );
  }
}

@QueryHandler(GetAdminFolderQuery)
export class GetAdminFolderHandler implements IQueryHandler<
  GetAdminFolderQuery,
  AdminFolderDetailResponseDto
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  async execute({
    id,
  }: GetAdminFolderQuery): Promise<AdminFolderDetailResponseDto> {
    const detail = await this.folders.findById(id);
    if (!detail) throw new AppException(VocabEx.FolderNotFound);
    return detail;
  }
}

@QueryHandler(GetFolderImpactQuery)
export class GetFolderImpactHandler implements IQueryHandler<
  GetFolderImpactQuery,
  FolderDeleteImpactResponseDto
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  async execute({
    id,
  }: GetFolderImpactQuery): Promise<FolderDeleteImpactResponseDto> {
    const impact = await this.folders.findImpact(id);
    if (!impact) throw new AppException(VocabEx.FolderNotFound);
    return impact;
  }
}

export const ADMIN_FOLDER_QUERY_HANDLERS = [
  ListAdminFoldersHandler,
  GetAdminFolderHandler,
  GetFolderImpactHandler,
];
