import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { includesAdmin } from '../../domain/role-permissions';
import { ROLE_QUERY_REPOSITORY } from '../ports/role-query.repository';
import type { IRoleQueryRepository } from '../ports/role-query.repository';
import { RoleResponseDto } from '../responses/role.response.dto';
import { ListRolesQuery } from './list-roles.query';

@QueryHandler(ListRolesQuery)
export class ListRolesHandler implements IQueryHandler<
  ListRolesQuery,
  RoleResponseDto[]
> {
  constructor(
    @Inject(ROLE_QUERY_REPOSITORY)
    private readonly roleRepository: IRoleQueryRepository,
  ) {}

  async execute(): Promise<RoleResponseDto[]> {
    const roles = await this.roleRepository.findRoles();
    return roles.map((role) => ({
      ...role,
      isProtected: includesAdmin([role]),
    }));
  }
}
