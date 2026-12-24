import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateFolderDto {
  @ApiProperty({
    example: 'My English Folder',
    minLength: 1,
    maxLength: 100,
  })
  @Transform(trimString)
  @IsString()
  @Length(1, 100)
  name: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'A folder to learn English vocabulary.',
    minLength: 1,
    maxLength: 500,
  })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @Length(1, 500)
  description?: string | null;
}

export class CreateFlashcardDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  folderId: string;

  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174001' })
  @IsUUID()
  @IsNotEmpty()
  wordId: string;
}
