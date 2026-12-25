import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { AdminWordListResponseDto } from '../responses/admin-word.response.dto';
import { ListAdminWordsQuery } from './list-admin-words.query';

@QueryHandler(ListAdminWordsQuery)
export class ListAdminWordsHandler implements IQueryHandler<
  ListAdminWordsQuery,
  AdminWordListResponseDto
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  async execute({
    page,
  }: ListAdminWordsQuery): Promise<AdminWordListResponseDto> {
    const { items, total } = await this.words.findPage(page);
    return new AdminWordListResponseDto(items, total, page.page, page.limit);
  }
}
