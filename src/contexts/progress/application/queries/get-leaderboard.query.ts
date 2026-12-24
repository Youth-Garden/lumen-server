import { PaginatedQuery } from '../../../../shared/application/cqrs/paginated.query';
import { LeaderboardPeriodEnum } from '../../domain/enums/progress.enum';

export class GetLeaderboardQuery extends PaginatedQuery {
  constructor(
    public readonly userId: string,
    public readonly period: LeaderboardPeriodEnum,
    page: number,
    limit: number,
  ) {
    super(page, limit);
  }
}
