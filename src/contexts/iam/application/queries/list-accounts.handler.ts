import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ACCOUNT_REPOSITORY } from '../ports/account.repository';
import type { IAccountRepository } from '../ports/account.repository';
import { AccountListResponseDto } from '../responses/account.response.dto';
import { ListAccountsQuery } from './list-accounts.query';

@QueryHandler(ListAccountsQuery)
export class ListAccountsHandler implements IQueryHandler<
  ListAccountsQuery,
  AccountListResponseDto
> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountRepository: IAccountRepository,
  ) {}

  async execute({
    filter,
  }: ListAccountsQuery): Promise<AccountListResponseDto> {
    const { items, total } = await this.accountRepository.findPage(filter);
    return new AccountListResponseDto(items, total, filter.page, filter.limit);
  }
}
