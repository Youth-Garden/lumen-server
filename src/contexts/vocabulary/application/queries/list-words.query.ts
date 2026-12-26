import { BaseFilterQuery } from '../../../../shared/application/cqrs/base-filter.query';
import { SortOrder } from '../../../../shared/presentation/dtos/pagination.dto';
import type { WordSortField } from '../../domain/repositories/vocabulary-word.repository.interface';

export class ListWordsQuery extends BaseFilterQuery {
  constructor(
    page?: number,
    limit?: number,
    search?: string,
    public readonly sortBy?: WordSortField,
    sortOrder?: SortOrder,
    public readonly cefrLevel?: string,
    public readonly partOfSpeech?: string,
  ) {
    super(page, limit, search, sortOrder);
  }
}
