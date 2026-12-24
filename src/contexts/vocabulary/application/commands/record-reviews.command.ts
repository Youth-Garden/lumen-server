import type { ReviewEvidence } from '../../domain/memory/review';

export interface ReviewInput {
  id: string;
  wordId: string;
  reviewedAt: Date;
  evidence: ReviewEvidence;
}

export class RecordReviewsCommand {
  constructor(
    public readonly userId: string,
    public readonly sentAt: Date,
    public readonly reviews: ReviewInput[],
  ) {}
}
