import { LearningProfile } from '../aggregates/learning-profile.aggregate';
import { Activity } from '../entities/activity.entity';

export const LEARNING_PROFILE_REPOSITORY = Symbol(
  'LEARNING_PROFILE_REPOSITORY',
);

export interface ILearningProfileRepository {
  findByUserId(userId: string): Promise<LearningProfile | null>;
  update<T>(
    userId: string,
    change: (profile: LearningProfile) => T,
  ): Promise<T>;
  recordActivities(userId: string, activities: Activity[]): Promise<void>;
}
