export class UndoReviewCommand {
  constructor(
    public readonly userId: string,
    public readonly reviewId: string,
  ) {}
}
