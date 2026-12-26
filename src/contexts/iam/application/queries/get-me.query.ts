export const userProfileCacheKey = (userId: string): string =>
  `user_profile_${userId}`;

export class GetMeQuery {
  constructor(public readonly userId: string) {}
}
