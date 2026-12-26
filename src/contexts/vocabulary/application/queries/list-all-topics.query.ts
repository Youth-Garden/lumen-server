import { PaginatedQuery } from '../../../../shared/application/cqrs/paginated.query';

export class ListAllTopicsQuery extends PaginatedQuery {
  constructor(
    public readonly userId: string,
    public readonly search?: string,
    page?: number,
    limit?: number,
  ) {
    super(page, limit);
  }
}
