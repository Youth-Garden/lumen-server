import { Module } from '@nestjs/common';
import { LEARNER_TIME_ZONE_REPOSITORY } from '../../application/ports/learner-time-zone.repository';
import { LearnerTimeZoneRepository } from './learner-time-zone.repository';

@Module({
  providers: [
    {
      provide: LEARNER_TIME_ZONE_REPOSITORY,
      useClass: LearnerTimeZoneRepository,
    },
  ],
  exports: [LEARNER_TIME_ZONE_REPOSITORY],
})
export class LearnerTimeZoneModule {}
