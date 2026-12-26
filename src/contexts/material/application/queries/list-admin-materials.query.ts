import { PaginatedQuery } from '../../../../shared/application/cqrs/paginated.query';
import type { AdminMaterialFilter } from '../ports/admin-material.repository';

export class ListAdminMaterialsQuery extends PaginatedQuery {
  constructor(
    public readonly filter: AdminMaterialFilter,
    page: number,
    limit: number,
  ) {
    super(page, limit);
  }
}
