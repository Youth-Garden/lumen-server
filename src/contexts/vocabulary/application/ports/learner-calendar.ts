import type { StudyTime } from '../../domain/memory/memory-state';

export const LEARNER_CALENDARS = Symbol('LEARNER_CALENDARS');

/** The days of one learner, in the time zone of that learner. */
export interface LearnerCalendar {
  timeZone: string;
  accountCreatedAt: Date;
  toLocalDate(time: Date): string;
  getStudyTime(now: Date): StudyTime;
}

export interface ILearnerCalendars {
  findByUserId(userId: string): Promise<LearnerCalendar>;
}
