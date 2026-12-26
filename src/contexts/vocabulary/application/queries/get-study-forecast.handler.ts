import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  type ForecastDay,
  forecastReviews,
} from '../../domain/memory/study-forecast';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../ports/learner-calendar';
import {
  type IStudyQueueRepository,
  STUDY_QUEUE_REPOSITORY,
} from '../ports/study-queue.repository';
import { GetStudyForecastQuery } from './get-study-forecast.query';

@QueryHandler(GetStudyForecastQuery)
export class GetStudyForecastHandler implements IQueryHandler<
  GetStudyForecastQuery,
  ForecastDay[]
> {
  constructor(
    @Inject(STUDY_QUEUE_REPOSITORY)
    private readonly queueRepo: IStudyQueueRepository,
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
  ) {}

  async execute({ userId }: GetStudyForecastQuery): Promise<ForecastDay[]> {
    const calendar = await this.calendars.findByUserId(userId);
    const words = await this.queueRepo.findStartedWords({ userId });
    return forecastReviews(
      words.map(({ state }) => state),
      calendar.getStudyTime(new Date()),
      (time) => calendar.toLocalDate(time),
    );
  }
}
