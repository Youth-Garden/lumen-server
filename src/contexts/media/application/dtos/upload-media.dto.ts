import { ApiProperty } from '@nestjs/swagger';
import { MediaPreset } from '../../domain/enums/media.enum';

export class UploadMediaDto {
  @ApiProperty({ type: 'string', format: 'binary' })
  file: string;

  @ApiProperty({ enum: MediaPreset, description: 'What the file is for' })
  preset: MediaPreset;
}
