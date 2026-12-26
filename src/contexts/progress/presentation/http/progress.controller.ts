import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { BuyStreakFreezeCommand } from '../../application/commands/buy-streak-freeze.command';
import { UpdateProgressSettingsCommand } from '../../application/commands/update-progress-settings.command';
import { GetHeatmapDto } from '../../application/dtos/get-heatmap.dto';
import { GetLeaderboardDto } from '../../application/dtos/get-leaderboard.dto';
import { ListActivitiesDto } from '../../application/dtos/list-activities.dto';
import { UpdateProgressSettingsDto } from '../../application/dtos/update-progress-settings.dto';
import { GetAllBadgesQuery } from '../../application/queries/get-all-badges.query';
import { GetDashboardQuery } from '../../application/queries/get-dashboard.query';
import { GetHeatmapQuery } from '../../application/queries/get-heatmap.query';
import { GetLeaderboardQuery } from '../../application/queries/get-leaderboard.query';
import { GetRecentActivitiesQuery } from '../../application/queries/get-recent-activities.query';
import { ActivityListResponseDto } from '../../application/responses/activity.response.dto';
import { BadgeResponseDto } from '../../application/responses/badge.response.dto';
import { DashboardResponseDto } from '../../application/responses/dashboard.response.dto';
import { HeatmapItemDto } from '../../application/responses/heatmap.response.dto';
import { LeaderboardResponseDto } from '../../application/responses/leaderboard.response.dto';

@ApiTags('Progress')
@ApiBearerAuth()
@Controller('progress')
export class ProgressController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get('dashboard')
  @SignedIn()
  @ApiOperation({ summary: 'Get user dashboard statistics' })
  @ApiResponse({
    status: 200,
    description: 'Dashboard stats retrieved successfully.',
    type: DashboardResponseDto,
  })
  async getDashboard(
    @CurrentUser() userId: string,
  ): Promise<DashboardResponseDto> {
    return this.queryBus.execute<GetDashboardQuery, DashboardResponseDto>(
      new GetDashboardQuery(userId),
    );
  }

  @Get('leaderboard')
  @SignedIn()
  @ApiOperation({ summary: 'Get the leaderboard for a period' })
  @ApiResponse({
    status: 200,
    description: 'Leaderboard retrieved successfully.',
    type: LeaderboardResponseDto,
  })
  async getLeaderboard(
    @CurrentUser() userId: string,
    @Query() queryDto: GetLeaderboardDto,
  ): Promise<LeaderboardResponseDto> {
    return this.queryBus.execute<GetLeaderboardQuery, LeaderboardResponseDto>(
      new GetLeaderboardQuery(
        userId,
        queryDto.period,
        queryDto.page,
        queryDto.limit,
      ),
    );
  }

  @Get('badges')
  @SignedIn()
  @ApiOperation({ summary: 'Get badges with the progress of the current user' })
  @ApiResponse({
    status: 200,
    description: 'Badges retrieved successfully.',
    type: [BadgeResponseDto],
  })
  async getBadges(@CurrentUser() userId: string): Promise<BadgeResponseDto[]> {
    return this.queryBus.execute<GetAllBadgesQuery, BadgeResponseDto[]>(
      new GetAllBadgesQuery(userId),
    );
  }

  @Get('heatmap')
  @SignedIn()
  @ApiOperation({ summary: 'Get user activity heatmap' })
  @ApiResponse({
    status: 200,
    description: 'Heatmap data retrieved successfully.',
    type: [HeatmapItemDto],
  })
  async getHeatmap(
    @CurrentUser() userId: string,
    @Query() queryDto: GetHeatmapDto,
  ): Promise<HeatmapItemDto[]> {
    return this.queryBus.execute<GetHeatmapQuery, HeatmapItemDto[]>(
      new GetHeatmapQuery(userId, queryDto.year),
    );
  }

  @Get('activities')
  @SignedIn()
  @ApiOperation({ summary: 'Get activity totals by day and type' })
  @ApiResponse({
    status: 200,
    description: 'Activities retrieved successfully.',
    type: ActivityListResponseDto,
  })
  async getActivities(
    @CurrentUser() userId: string,
    @Query() queryDto: ListActivitiesDto,
  ): Promise<ActivityListResponseDto> {
    return this.queryBus.execute<
      GetRecentActivitiesQuery,
      ActivityListResponseDto
    >(new GetRecentActivitiesQuery(userId, queryDto.page, queryDto.limit));
  }

  @Put('settings')
  @SignedIn()
  @ApiOperation({ summary: 'Update progress settings' })
  @ApiBody({ type: UpdateProgressSettingsDto })
  @ApiResponse({
    status: 200,
    description: 'Progress settings updated successfully.',
  })
  async updateSettings(
    @CurrentUser() userId: string,
    @Body() dto: UpdateProgressSettingsDto,
  ): Promise<void> {
    await this.commandBus.execute(
      new UpdateProgressSettingsCommand(userId, dto.dailyGoalMinutes),
    );
  }

  @Post('streak-freeze')
  @SignedIn()
  @ApiOperation({ summary: 'Buy a streak freeze with 500 XP points' })
  @ApiResponse({
    status: 200,
    description: 'Streak freeze purchased successfully.',
  })
  async buyStreakFreeze(@CurrentUser() userId: string): Promise<void> {
    await this.commandBus.execute(new BuyStreakFreezeCommand(userId));
  }
}
