import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  ADMIN_REVIEW_REPOSITORY,
  type IAdminReviewRepository,
} from '../ports/admin-review.repository';
import { AdminContentSummaryResponseDto } from '../responses/admin-review.response.dto';
import { GetContentSummaryQuery } from './get-content-summary.query';

@QueryHandler(GetContentSummaryQuery)
export class GetContentSummaryHandler implements IQueryHandler<
  GetContentSummaryQuery,
  AdminContentSummaryResponseDto
> {
  constructor(
    @Inject(ADMIN_REVIEW_REPOSITORY)
    private readonly reviews: IAdminReviewRepository,
  ) {}

  execute(): Promise<AdminContentSummaryResponseDto> {
    return this.reviews.getContentSummary();
  }
}
