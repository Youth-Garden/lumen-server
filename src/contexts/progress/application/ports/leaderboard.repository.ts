export const LEADERBOARD_REPOSITORY = Symbol('LEADERBOARD_REPOSITORY');

export interface LeaderboardRow {
  rank: number;
  userId: string;
  fullName: string | null;
  avatarUrl: string | null;
  xp: number;
}

export interface LeaderboardPage {
  items: LeaderboardRow[];
  totalItems: number;
  currentUser: LeaderboardRow | null;
}

export interface ILeaderboardRepository {
  findAllTime(
    userId: string,
    page: number,
    limit: number,
  ): Promise<LeaderboardPage>;
  findSince(
    since: Date,
    userId: string,
    page: number,
    limit: number,
  ): Promise<LeaderboardPage>;
}
