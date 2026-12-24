import { UserProgress } from '../aggregates/user-progress.aggregate';

export const USER_PROGRESS_REPOSITORY = Symbol('USER_PROGRESS_REPOSITORY');

export interface IUserProgressRepository {
  updateMany(
    userId: string,
    flashcardIds: string[],
    change: (progress: UserProgress) => void,
  ): Promise<void>;
}
