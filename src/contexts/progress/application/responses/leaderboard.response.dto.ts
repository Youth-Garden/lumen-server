import { ApiProperty } from '@nestjs/swagger';
import { PageMetaDto } from '../../../../shared/presentation/dtos/paginated-response.dto';

export class LeaderboardItemDto {
  @ApiProperty()
  rank: number;

  @ApiProperty()
  userId: string;

  @ApiProperty({ type: String, nullable: true })
  fullName: string | null;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl: string | null;

  @ApiProperty()
  xp: number;

  @ApiProperty()
  isCurrentUser: boolean;
}

export class CurrentUserRankDto {
  @ApiProperty({ type: Number, nullable: true })
  rank: number | null;

  @ApiProperty()
  xp: number;
}

export class LeaderboardResponseDto {
  @ApiProperty({ type: [LeaderboardItemDto] })
  items: LeaderboardItemDto[];

  @ApiProperty({ type: PageMetaDto })
  meta: PageMetaDto;

  @ApiProperty({ type: CurrentUserRankDto })
  currentUser: CurrentUserRankDto;
}
