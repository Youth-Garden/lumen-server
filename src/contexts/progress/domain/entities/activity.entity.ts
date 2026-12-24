export class Activity {
  constructor(
    public readonly id: string,
    public readonly userId: string,
    public readonly type: string,
    public readonly title: string,
    public readonly description: string,
    public readonly xpEarned: number,
    public readonly durationMinutes: number,
    public readonly timestamp: Date,
    /** The learner's day (YYYY-MM-DD) at that time. */
    public readonly localDate: string,
  ) {}

  static create(
    id: string,
    userId: string,
    type: string,
    title: string,
    description: string,
    xpEarned: number,
    durationMinutes: number,
    timestamp: Date,
    localDate: string,
  ): Activity {
    return new Activity(
      id,
      userId,
      type,
      title,
      description,
      xpEarned,
      durationMinutes,
      timestamp,
      localDate,
    );
  }
}
