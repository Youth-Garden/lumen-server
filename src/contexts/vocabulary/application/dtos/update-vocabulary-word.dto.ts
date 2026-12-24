import {
  IntersectionType,
  OmitType,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import { CreateVocabularyWordDto } from './create-vocabulary-word.dto';

export class UpdateVocabularyWordDto extends IntersectionType(
  PartialType(OmitType(CreateVocabularyWordDto, ['term'])),
  PartialType(PickType(CreateVocabularyWordDto, ['term']), {
    skipNullProperties: false,
  }),
) {}
