import { ApiProperty } from '@nestjs/swagger';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import type {
  AdminFolderDetail,
  AdminFolderItem,
  AdminTopicItem,
  FolderDeleteImpact,
} from '../ports/admin-folder.repository';

export class AdminFolderItemDto implements AdminFolderItem {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: Object })
  name: I18nString;

  @ApiProperty({ type: Object, nullable: true })
  category: I18nString | null;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  wordCount: number;

  @ApiProperty()
  topicCount: number;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  version: number;
}

export class AdminFolderListResponseDto extends PaginatedResponseDto<AdminFolderItemDto> {
  @ApiProperty({ type: [AdminFolderItemDto] })
  declare items: AdminFolderItemDto[];
}

export class AdminTopicItemDto implements AdminTopicItem {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: Object })
  name: I18nString;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  wordCount: number;

  @ApiProperty()
  version: number;
}

export class AdminFolderDetailResponseDto implements AdminFolderDetail {
  @ApiProperty()
  id: string;

  @ApiProperty({ type: Object })
  name: I18nString;

  @ApiProperty({ type: Object, nullable: true })
  description: I18nString | null;

  @ApiProperty({ type: Object, nullable: true })
  category: I18nString | null;

  @ApiProperty({ type: String, nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  wordCount: number;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  version: number;

  @ApiProperty({ type: [AdminTopicItemDto] })
  topics: AdminTopicItemDto[];
}

export class FolderDeleteImpactResponseDto implements FolderDeleteImpact {
  @ApiProperty()
  words: number;

  @ApiProperty()
  topics: number;

  @ApiProperty()
  learners: number;
}
