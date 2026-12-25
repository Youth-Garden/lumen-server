import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import { ACCOUNT_REPOSITORY } from '../ports/account.repository';
import type { IAccountRepository } from '../ports/account.repository';
import { AccountContactResponseDto } from '../responses/account.response.dto';
import { ViewAccountContactCommand } from './view-account-contact.command';

@CommandHandler(ViewAccountContactCommand)
export class ViewAccountContactHandler implements ICommandHandler<
  ViewAccountContactCommand,
  AccountContactResponseDto
> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountRepository: IAccountRepository,
  ) {}

  async execute({
    userId,
  }: ViewAccountContactCommand): Promise<AccountContactResponseDto> {
    const contact = await this.accountRepository.viewContact(userId);
    if (!contact) throw new AppException(AuthEx.UserNotFound);
    return contact;
  }
}
