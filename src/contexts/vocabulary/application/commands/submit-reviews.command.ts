import type { ReviewDecisionInput } from '../../domain/review-content';

export class SubmitReviewsCommand {
  constructor(public readonly input: ReviewDecisionInput) {}
}
