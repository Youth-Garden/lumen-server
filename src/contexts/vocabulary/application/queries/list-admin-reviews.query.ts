import type { AdminReviewPageFilter } from '../ports/admin-review.repository';

export class ListAdminReviewsQuery {
  constructor(public readonly filter: AdminReviewPageFilter) {}
}
