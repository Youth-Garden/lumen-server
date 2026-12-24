/** Published once per lesson and day of the learner. */
export class DictationCompletedEvent {
  constructor(
    public readonly userId: string,
    public readonly materialId: string,
    public readonly title: string,
    public readonly xpEarned: number,
    public readonly durationMinutes: number,
    public readonly completedAt: Date,
    /** The learner's day (YYYY-MM-DD) that got the reward. */
    public readonly localDate: string,
  ) {}
}
