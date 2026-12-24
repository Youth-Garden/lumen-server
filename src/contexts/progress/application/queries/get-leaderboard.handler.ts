import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { startOfServerWeek } from '../../../../shared/utils';
import { LeaderboardPeriodEnum } from '../../domain/enums/progress.enum';
import { LEADERBOARD_REPOSITORY } from '../ports/leaderboard.repository';
import type { ILeaderboardRepository } from '../ports/leaderboard.repository';
import { LeaderboardResponseDto } from '../responses/leaderboard.response.dto';
import { GetLeaderboardQuery } from './get-leaderboard.query';

@QueryHandler(GetLeaderboardQuery)
export class GetLeaderboardHandler implements IQueryHandler<
  GetLeaderboardQuery,
  LeaderboardResponseDto
> {
  constructor(
    @Inject(LEADERBOARD_REPOSITORY)
    private readonly leaderboardRepo: ILeaderboardRepository,
  ) {}

  async execute(query: GetLeaderboardQuery): Promise<LeaderboardResponseDto> {
    const { userId, period, page, limit } = query;
    const result =
      period === LeaderboardPeriodEnum.WEEKLY
        ? await this.leaderboardRepo.findSince(
            startOfServerWeek(new Date()),
            userId,
            page,
            limit,
          )
        : await this.leaderboardRepo.findAllTime(userId, page, limit);

    const items = result.items.map((row) => ({
      ...row,
      isCurrentUser: row.userId === userId,
    }));
    return {
      ...new PaginatedResponseDto(items, result.totalItems, page, limit),
      currentUser: {
        rank: result.currentUser?.rank ?? null,
        xp: result.currentUser?.xp ?? 0,
      },
    };
  }
}
