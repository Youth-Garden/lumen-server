import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../../../shared/constants/enums';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { LockAccountCommand } from '../../application/commands/lock-account.command';
import { RevokeAccountSessionsCommand } from '../../application/commands/revoke-account-sessions.command';
import { UnlockAccountCommand } from '../../application/commands/unlock-account.command';
import { UpdateAccountCommand } from '../../application/commands/update-account.command';
import { ViewAccountContactCommand } from '../../application/commands/view-account-contact.command';
import {
  ListAccountsDto,
  LockAccountDto,
  UpdateAccountDto,
} from '../../application/dtos/account.dto';
import { GetAccountQuery } from '../../application/queries/get-account.query';
import { ListAccountsQuery } from '../../application/queries/list-accounts.query';
import {
  AccountContactResponseDto,
  AccountDetailResponseDto,
  AccountListResponseDto,
} from '../../application/responses/account.response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/users')
export class AccountController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermissions(Permission.USER_READ)
  @ApiOperation({ summary: 'List people, with masked emails' })
  @ApiResponse({ status: 200, type: AccountListResponseDto })
  async list(
    @Query() filter: ListAccountsDto,
  ): Promise<AccountListResponseDto> {
    return this.queryBus.execute<ListAccountsQuery, AccountListResponseDto>(
      new ListAccountsQuery(filter),
    );
  }

  @Get(':id')
  @RequirePermissions(Permission.USER_READ)
  @ApiOperation({ summary: 'Get one person, with a masked email' })
  @ApiResponse({ status: 200, type: AccountDetailResponseDto })
  @ApiResponse({ status: 404, description: 'There is no such person.' })
  async get(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<AccountDetailResponseDto> {
    return this.queryBus.execute<GetAccountQuery, AccountDetailResponseDto>(
      new GetAccountQuery(id),
    );
  }

  @Post(':id/contact-views')
  @RequirePermissions(Permission.USER_READ_CONTACT)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'See the email and phone; each view is logged' })
  @ApiResponse({ status: 201, type: AccountContactResponseDto })
  @ApiResponse({ status: 404, description: 'There is no such person.' })
  async viewContact(
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<AccountContactResponseDto> {
    return this.commandBus.execute<
      ViewAccountContactCommand,
      AccountContactResponseDto
    >(new ViewAccountContactCommand(id));
  }

  @Put(':id')
  @RequirePermissions(Permission.USER_UPDATE)
  @ApiOperation({ summary: 'Correct a name or remove a picture' })
  @ApiResponse({ status: 200 })
  @ApiResponse({ status: 403, description: 'Only an admin can change staff.' })
  @ApiResponse({ status: 404, description: 'There is no such person.' })
  async update(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { fullName, removeAvatar }: UpdateAccountDto,
  ): Promise<void> {
    await this.commandBus.execute<UpdateAccountCommand, void>(
      new UpdateAccountCommand(callerId, id, fullName, removeAvatar),
    );
  }

  @Post(':id/lock')
  @RequirePermissions(Permission.USER_LOCK)
  @ApiOperation({ summary: 'Lock an account and sign it out everywhere' })
  @ApiResponse({ status: 201 })
  @ApiResponse({ status: 403, description: 'Own account, or staff.' })
  @ApiResponse({ status: 404, description: 'There is no such person.' })
  @ApiResponse({ status: 409, description: 'The last active admin.' })
  async lock(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
    @Body() { reason }: LockAccountDto,
  ): Promise<void> {
    await this.commandBus.execute<LockAccountCommand, void>(
      new LockAccountCommand(callerId, id, reason),
    );
  }

  @Delete(':id/lock')
  @RequirePermissions(Permission.USER_LOCK)
  @ApiOperation({ summary: 'Unlock an account' })
  @ApiResponse({ status: 200 })
  @ApiResponse({ status: 403, description: 'Only an admin can unlock staff.' })
  @ApiResponse({ status: 404, description: 'There is no such person.' })
  async unlock(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    await this.commandBus.execute<UnlockAccountCommand, void>(
      new UnlockAccountCommand(callerId, id),
    );
  }

  @Post(':id/session-revocations')
  @RequirePermissions(Permission.USER_REVOKE_SESSIONS)
  @ApiOperation({ summary: 'Sign a person out everywhere' })
  @ApiResponse({ status: 201 })
  @ApiResponse({
    status: 403,
    description: 'Only an admin can do it to staff.',
  })
  @ApiResponse({ status: 404, description: 'There is no such person.' })
  async revokeSessions(
    @CurrentUser() callerId: string,
    @Param('id', createUuidParamPipe('id')) id: string,
  ): Promise<void> {
    await this.commandBus.execute<RevokeAccountSessionsCommand, void>(
      new RevokeAccountSessionsCommand(callerId, id),
    );
  }
}
