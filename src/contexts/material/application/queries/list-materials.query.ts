import { PaginatedQuery } from '../../../../shared/application/cqrs/paginated.query';
import type { MaterialFilter } from '../ports/material-query.repository';

export class ListMaterialsQuery extends PaginatedQuery {
  constructor(
    public readonly userId: string,
    public readonly filter: MaterialFilter,
    page?: number,
    limit?: number,
  ) {
    super(page, limit);
  }
}
