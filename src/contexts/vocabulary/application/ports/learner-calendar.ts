export const LEARNER_CALENDARS = Symbol('LEARNER_CALENDARS');

/** The days of one learner, in the time zone of that learner. */
export interface LearnerCalendar {
  timeZone: string;
  accountCreatedAt: Date;
  toLocalDate(time: Date): string;
  /** The moment the day that contains `time` ends. */
  getEndOfDay(time: Date): Date;
}

export interface ILearnerCalendars {
  findByUserId(userId: string): Promise<LearnerCalendar>;
}
