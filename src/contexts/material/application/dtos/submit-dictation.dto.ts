import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  MAX_DICTATION_ANSWER_LENGTH,
  MAX_DICTATION_ANSWERS,
} from '../../domain/constants/dictation.constants';

export class DictationAnswerDto {
  @ApiProperty({ format: 'uuid', description: 'The id of the sentence' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsUUID()
  transcriptId: string;

  @ApiProperty({ maxLength: MAX_DICTATION_ANSWER_LENGTH })
  @IsString()
  @MaxLength(MAX_DICTATION_ANSWER_LENGTH)
  userInput: string;
}

export class SubmitDictationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  materialId: string;

  @ApiProperty({
    type: [DictationAnswerDto],
    minItems: 1,
    maxItems: MAX_DICTATION_ANSWERS,
    description: 'A sentence that is not sent counts as empty',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_DICTATION_ANSWERS)
  @ArrayUnique((answer?: DictationAnswerDto) => answer?.transcriptId)
  @ValidateNested({ each: true })
  @Type(() => DictationAnswerDto)
  answers: DictationAnswerDto[];
}
