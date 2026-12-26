import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { WordDeleteImpactResponseDto } from '../responses/admin-word.response.dto';
import { GetBulkWordImpactQuery } from './get-bulk-word-impact.query';

@QueryHandler(GetBulkWordImpactQuery)
export class GetBulkWordImpactHandler implements IQueryHandler<
  GetBulkWordImpactQuery,
  WordDeleteImpactResponseDto
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  execute({
    wordIds,
  }: GetBulkWordImpactQuery): Promise<WordDeleteImpactResponseDto> {
    return this.words.findImpact(wordIds);
  }
}
