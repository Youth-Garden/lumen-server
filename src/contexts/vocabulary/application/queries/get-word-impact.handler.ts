import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { WordDeleteImpactResponseDto } from '../responses/admin-word.response.dto';
import { GetWordImpactQuery } from './get-word-impact.query';

@QueryHandler(GetWordImpactQuery)
export class GetWordImpactHandler implements IQueryHandler<
  GetWordImpactQuery,
  WordDeleteImpactResponseDto
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  async execute({
    wordId,
  }: GetWordImpactQuery): Promise<WordDeleteImpactResponseDto> {
    if (!(await this.words.exists(wordId))) {
      throw new AppException(VocabEx.WordNotFound);
    }
    return this.words.findImpact([wordId]);
  }
}
