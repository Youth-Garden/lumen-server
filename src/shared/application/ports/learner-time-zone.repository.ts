export interface ILearnerTimeZoneRepository {
  findTimeZone(userId: string): Promise<string>;
}

export const LEARNER_TIME_ZONE_REPOSITORY = Symbol(
  'LEARNER_TIME_ZONE_REPOSITORY',
);
