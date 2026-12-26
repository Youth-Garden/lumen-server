import { ApiProperty } from '@nestjs/swagger';
import type { CsvImportRowError } from '../../domain/word-csv';

export class CsvImportRowErrorDto implements CsvImportRowError {
  @ApiProperty()
  row: number;

  @ApiProperty()
  column: string;

  @ApiProperty()
  reason: string;
}

export class ImportPreviewResponseDto {
  @ApiProperty()
  checksum: string;

  @ApiProperty()
  newWords: number;

  @ApiProperty({ type: [String] })
  skipped: string[];

  @ApiProperty()
  skippedTotal: number;

  @ApiProperty({ type: [CsvImportRowErrorDto] })
  errors: CsvImportRowErrorDto[];

  @ApiProperty()
  errorsTotal: number;
}

export class ImportCommitResponseDto {
  @ApiProperty()
  created: number;

  @ApiProperty()
  skipped: number;
}
