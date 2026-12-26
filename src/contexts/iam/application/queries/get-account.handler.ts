import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import { ACCOUNT_REPOSITORY } from '../ports/account.repository';
import type { IAccountRepository } from '../ports/account.repository';
import { AccountDetailResponseDto } from '../responses/account.response.dto';
import { GetAccountQuery } from './get-account.query';

@QueryHandler(GetAccountQuery)
export class GetAccountHandler implements IQueryHandler<
  GetAccountQuery,
  AccountDetailResponseDto
> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountRepository: IAccountRepository,
  ) {}

  async execute({
    userId,
  }: GetAccountQuery): Promise<AccountDetailResponseDto> {
    const account = await this.accountRepository.findDetail(userId);
    if (!account) throw new AppException(AuthEx.UserNotFound);
    return account;
  }
}
