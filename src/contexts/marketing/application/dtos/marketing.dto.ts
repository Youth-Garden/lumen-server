import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  AdminPaginationDto,
  SortOrder,
} from '../../../../shared/presentation/dtos/pagination.dto';
import {
  BannerEventType,
  BroadcastStatus,
  MarketingAudience,
  MarketingPublishStatus,
} from '../../domain/enums/marketing.enum';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const toStringArray = ({ value }: { value: unknown }): unknown => {
  if (value === undefined || value === null || value === '') return undefined;
  return Array.isArray(value) ? value : [value];
};

export class BilingualInputDto {
  @ApiProperty()
  @IsString()
  en: string;

  @ApiProperty()
  @IsString()
  vi: string;
}

export class ListCampaignsDto extends AdminPaginationDto {
  @ApiPropertyOptional()
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: MarketingPublishStatus, isArray: true })
  @Transform(toStringArray)
  @IsOptional()
  @IsArray()
  @IsEnum(MarketingPublishStatus, { each: true })
  status?: MarketingPublishStatus[];

  @ApiPropertyOptional({ enum: ['startsAt', 'updatedAt'] })
  @IsOptional()
  @IsIn(['startsAt', 'updatedAt'])
  sort?: 'startsAt' | 'updatedAt';

  @ApiPropertyOptional({ enum: SortOrder })
  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder;
}

export class ListBannersDto extends ListCampaignsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  campaignId?: string;
}

export class ListBroadcastsDto extends AdminPaginationDto {
  @ApiPropertyOptional()
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: BroadcastStatus, isArray: true })
  @Transform(toStringArray)
  @IsOptional()
  @IsArray()
  @IsEnum(BroadcastStatus, { each: true })
  status?: BroadcastStatus[];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @ApiPropertyOptional({ enum: ['scheduledAt', 'updatedAt'] })
  @IsOptional()
  @IsIn(['scheduledAt', 'updatedAt'])
  sort?: 'scheduledAt' | 'updatedAt';

  @ApiPropertyOptional({ enum: SortOrder })
  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder;
}

export class SaveCampaignDto {
  @ApiProperty()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ nullable: true })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiProperty({ enum: MarketingAudience })
  @IsEnum(MarketingAudience)
  audience: MarketingAudience;

  @ApiProperty()
  @IsDateString()
  startsAt: string;

  @ApiProperty()
  @IsDateString()
  endsAt: string;
}

export class UpdateCampaignDto extends SaveCampaignDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;
}

export class SaveBannerDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  campaignId?: string | null;

  @ApiProperty({ type: BilingualInputDto })
  @ValidateNested()
  @Type(() => BilingualInputDto)
  title: BilingualInputDto;

  @ApiProperty({ type: BilingualInputDto })
  @ValidateNested()
  @Type(() => BilingualInputDto)
  body: BilingualInputDto;

  @ApiProperty({ type: BilingualInputDto })
  @ValidateNested()
  @Type(() => BilingualInputDto)
  ctaLabel: BilingualInputDto;

  @ApiProperty()
  @IsString()
  @MaxLength(255)
  ctaPath: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  imageUrl?: string | null;

  @ApiProperty({ enum: MarketingAudience })
  @IsEnum(MarketingAudience)
  audience: MarketingAudience;

  @ApiProperty()
  @IsDateString()
  startsAt: string;

  @ApiProperty()
  @IsDateString()
  endsAt: string;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  priority: number;
}

export class UpdateBannerDto extends SaveBannerDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;
}

export class SaveBroadcastDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  campaignId?: string | null;

  @ApiProperty({ type: BilingualInputDto })
  @ValidateNested()
  @Type(() => BilingualInputDto)
  title: BilingualInputDto;

  @ApiProperty({ type: BilingualInputDto })
  @ValidateNested()
  @Type(() => BilingualInputDto)
  body: BilingualInputDto;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  path?: string | null;

  @ApiProperty({ enum: MarketingAudience })
  @IsEnum(MarketingAudience)
  audience: MarketingAudience;
}

export class UpdateBroadcastDto extends SaveBroadcastDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;
}

export class SetPublishStatusDto {
  @ApiProperty({
    enum: [MarketingPublishStatus.PUBLISHED, MarketingPublishStatus.PAUSED],
  })
  @IsIn([MarketingPublishStatus.PUBLISHED, MarketingPublishStatus.PAUSED])
  status: MarketingPublishStatus.PUBLISHED | MarketingPublishStatus.PAUSED;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;
}

export class SendBroadcastDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string | null;
}

export class RecordBannerEventDto {
  @ApiProperty({ enum: BannerEventType })
  @IsEnum(BannerEventType)
  type: BannerEventType;
}
