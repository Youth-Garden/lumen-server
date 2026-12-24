export class FlashcardsReviewedEvent {
  constructor(
    public readonly userId: string,
    public readonly flashcardIds: string[],
  ) {}
}
