import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ACCOUNT_ACCESS_REPOSITORY } from '../../../../shared/application/ports/account-access.repository';
import type { IAccountAccessRepository } from '../../../../shared/application/ports/account-access.repository';
import { AppException, CommonEx } from '../../../../shared/domain/exceptions';
import { MyAccessResponseDto } from '../responses/my-access.response.dto';
import { GetMyAccessQuery } from './get-my-access.query';

@QueryHandler(GetMyAccessQuery)
export class GetMyAccessHandler implements IQueryHandler<
  GetMyAccessQuery,
  MyAccessResponseDto
> {
  constructor(
    @Inject(ACCOUNT_ACCESS_REPOSITORY)
    private readonly accountAccessRepository: IAccountAccessRepository,
  ) {}

  async execute(query: GetMyAccessQuery): Promise<MyAccessResponseDto> {
    const access = await this.accountAccessRepository.findActive(
      query.userId,
      query.sessionId,
    );
    if (!access) throw new AppException(CommonEx.Unauthorized);
    return access;
  }
}
