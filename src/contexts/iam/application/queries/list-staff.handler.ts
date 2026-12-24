import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ROLE_QUERY_REPOSITORY } from '../ports/role-query.repository';
import type { IRoleQueryRepository } from '../ports/role-query.repository';
import { StaffListResponseDto } from '../responses/role.response.dto';
import { ListStaffQuery } from './list-staff.query';

@QueryHandler(ListStaffQuery)
export class ListStaffHandler implements IQueryHandler<
  ListStaffQuery,
  StaffListResponseDto
> {
  constructor(
    @Inject(ROLE_QUERY_REPOSITORY)
    private readonly roleRepository: IRoleQueryRepository,
  ) {}

  async execute({ filter }: ListStaffQuery): Promise<StaffListResponseDto> {
    const { items, total } = await this.roleRepository.findStaff(filter);
    return new StaffListResponseDto(items, total, filter.page, filter.limit);
  }
}
