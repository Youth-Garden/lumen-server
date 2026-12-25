import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  ADMIN_REVIEW_REPOSITORY,
  type IAdminReviewRepository,
} from '../ports/admin-review.repository';
import { AdminReviewListResponseDto } from '../responses/admin-review.response.dto';
import { ListAdminReviewsQuery } from './list-admin-reviews.query';

@QueryHandler(ListAdminReviewsQuery)
export class ListAdminReviewsHandler implements IQueryHandler<
  ListAdminReviewsQuery,
  AdminReviewListResponseDto
> {
  constructor(
    @Inject(ADMIN_REVIEW_REPOSITORY)
    private readonly reviews: IAdminReviewRepository,
  ) {}

  async execute({
    filter,
  }: ListAdminReviewsQuery): Promise<AdminReviewListResponseDto> {
    const { items, total } = await this.reviews.findReviewPage(filter);
    return new AdminReviewListResponseDto(
      items,
      total,
      filter.page,
      filter.limit,
    );
  }
}
