import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  AdminListDto,
  trimText,
} from '../../../../shared/presentation/dtos/admin-list.dto';
import {
  ADMIN_FOLDER_SORTS,
  type AdminFolderSort,
} from '../ports/admin-folder.repository';
import { WordSelectionDto } from './admin-word-filter.dto';

export class ListAdminFoldersDto extends AdminListDto {
  @ApiPropertyOptional({ enum: ADMIN_FOLDER_SORTS, default: 'name' })
  @IsOptional()
  @IsIn(ADMIN_FOLDER_SORTS)
  sort: AdminFolderSort = 'name';
}

export class BilingualNameDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  en: string;

  @ApiProperty({ maxLength: 100 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  vi: string;
}

export class BilingualCategoryDto {
  @ApiProperty({ maxLength: 60 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  en: string;

  @ApiProperty({ maxLength: 60 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  vi: string;
}

export class BilingualDescriptionDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  en?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  vi?: string;
}

export class SaveAdminFolderDto {
  @ApiProperty({ type: BilingualNameDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => BilingualNameDto)
  name: BilingualNameDto;

  @ApiPropertyOptional({ type: BilingualDescriptionDto, nullable: true })
  @IsOptional()
  @ValidateIf(({ description }: SaveAdminFolderDto) => description !== null)
  @IsObject()
  @ValidateNested()
  @Type(() => BilingualDescriptionDto)
  description?: BilingualDescriptionDto | null;

  @ApiProperty({ type: BilingualCategoryDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => BilingualCategoryDto)
  category: BilingualCategoryDto;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf(({ imageUrl }: SaveAdminFolderDto) => imageUrl !== null)
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  imageUrl?: string | null;
}

export class UpdateAdminFolderDto extends SaveAdminFolderDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  version: number;
}

export class SaveAdminTopicDto {
  @ApiProperty({ type: BilingualNameDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => BilingualNameDto)
  name: BilingualNameDto;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf(({ imageUrl }: SaveAdminTopicDto) => imageUrl !== null)
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  imageUrl?: string | null;
}

export class UpdateAdminTopicDto extends SaveAdminTopicDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  version: number;
}

export class AddFolderWordsDto {
  @ApiProperty({ type: WordSelectionDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => WordSelectionDto)
  selection: WordSelectionDto;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  topicId?: string;
}

export class RemoveFolderWordsDto {
  @ApiProperty({ type: WordSelectionDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => WordSelectionDto)
  selection: WordSelectionDto;
}

export class MoveFolderWordsDto {
  @ApiProperty({ type: WordSelectionDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => WordSelectionDto)
  selection: WordSelectionDto;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  @ValidateIf(({ topicId }: MoveFolderWordsDto) => topicId !== null)
  @IsUUID()
  topicId: string | null;
}

export class ReorderTopicsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayUnique((id: unknown) => String(id).toLowerCase())
  @IsUUID(undefined, { each: true })
  topicIds: string[];
}
