import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IamController } from './presentation/http/iam.controller';
import { SendEmailOtpHandler } from './application/commands/send-email-otp.handler';
import { VerifyEmailOtpHandler } from './application/commands/verify-email-otp.handler';
import { RefreshTokenHandler } from './application/commands/refresh-token.handler';
import { GoogleLoginHandler } from './application/commands/google-login.handler';
import { LogoutHandler } from './application/commands/logout.handler';
import { GetMeHandler } from './application/queries/get-me.handler';
import { ListSessionsHandler } from './application/queries/list-sessions.handler';
import { UpdateLanguageHandler } from './application/commands/update-language.handler';
import { UpdateProfileHandler } from './application/commands/update-profile.handler';
import { UpdateTimeZoneHandler } from './application/commands/update-time-zone.handler';
import { RevokeOtherSessionsHandler } from './application/commands/revoke-other-sessions.handler';
import { RevokeSessionHandler } from './application/commands/revoke-session.handler';
import { SignInService } from './application/services/sign-in.service';
import { SESSION_REPOSITORY } from './domain/repositories/session.repository.interface';
import { ExpiredSessionCleanupJob } from './infrastructure/jobs/expired-session-cleanup.job';
import { SessionRepository } from './infrastructure/repositories/session.repository';
import { UserRepository } from './infrastructure/repositories/user.repository';
import { OtpRepository } from './infrastructure/repositories/otp.repository';
import { OTP_REPOSITORY } from './domain/repositories/otp.repository.interface';
import { USER_REPOSITORY } from './domain/repositories/user.repository.interface';
import {
  HashingService,
  TokenService,
  GoogleAuthService,
} from '../../shared/application/services';
import { JwtStrategy } from '../../shared/infrastructure/strategies/jwt.strategy';
import { UserEntity } from './infrastructure/entities/user.entity';
import { AuditLogEntity } from './infrastructure/entities/audit-log.entity';
import { RoleEntity } from './infrastructure/entities/role.entity';
import { UserRoleEntity } from './infrastructure/entities/user-role.entity';
import { AccountAccessRepository } from './infrastructure/repositories/account-access.repository';
import { ACCOUNT_ACCESS_REPOSITORY } from '../../shared/application/ports/account-access.repository';
import { GetMyAccessHandler } from './application/queries/get-my-access.handler';
import { AuditLogController } from './presentation/http/audit-log.controller';
import { ListAuditLogsHandler } from './application/queries/list-audit-logs.handler';
import { AUDIT_LOG_REPOSITORY } from './application/ports/audit-log.repository';
import { AuditLogRepository } from './infrastructure/repositories/audit-log.repository';
import { CreateRoleHandler } from './application/commands/create-role.handler';
import { UpdateRoleHandler } from './application/commands/update-role.handler';
import { DeleteRoleHandler } from './application/commands/delete-role.handler';
import { AssignRoleHandler } from './application/commands/assign-role.handler';
import { UnassignRoleHandler } from './application/commands/unassign-role.handler';
import { ListPermissionsHandler } from './application/queries/list-permissions.handler';
import { ListRolesHandler } from './application/queries/list-roles.handler';
import { ListStaffHandler } from './application/queries/list-staff.handler';
import { ACCESS_CHANGE_REPOSITORY } from './application/ports/access-change.repository';
import { ROLE_QUERY_REPOSITORY } from './application/ports/role-query.repository';
import { AuditLogModule } from './infrastructure/audit/audit-log.module';
import { AccessChangeRepository } from './infrastructure/repositories/access-change.repository';
import { RoleQueryRepository } from './infrastructure/repositories/role-query.repository';
import { LockAccountHandler } from './application/commands/lock-account.handler';
import { RevokeAccountSessionsHandler } from './application/commands/revoke-account-sessions.handler';
import { UnlockAccountHandler } from './application/commands/unlock-account.handler';
import { UpdateAccountHandler } from './application/commands/update-account.handler';
import { ViewAccountContactHandler } from './application/commands/view-account-contact.handler';
import { ACCOUNT_REPOSITORY } from './application/ports/account.repository';
import { GetAccountHandler } from './application/queries/get-account.handler';
import { ListAccountsHandler } from './application/queries/list-accounts.handler';
import { AccountRepository } from './infrastructure/repositories/account.repository';
import { AccountDataService } from './application/services/account-data.service';
import { AccountController } from './presentation/http/account.controller';
import { AccountDataController } from './presentation/http/account-data.controller';
import { RoleController } from './presentation/http/role.controller';
import { SessionEntity } from './infrastructure/entities/session.entity';
import { ConfigService } from '@nestjs/config';
import { IamEmailService } from './application/services/iam-email.service';
import { EmailModule } from '../../shared/infrastructure/mail/email.module';
import { CommonModule } from '../../shared/shared.module';
import { StorageModule } from '../../shared/infrastructure/storage/storage.module';
import { TypedConfigService } from '../../shared/infrastructure/config';

@Module({
  imports: [
    CommonModule,
    StorageModule,
    AuditLogModule,
    TypeOrmModule.forFeature([
      UserEntity,
      SessionEntity,
      RoleEntity,
      UserRoleEntity,
      AuditLogEntity,
    ]),
    CqrsModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('jwt.secret'),
        signOptions: {
          expiresIn: config.get<number>('jwt.expiresIn'),
        },
      }),
    }),
    EmailModule,
  ],
  controllers: [
    IamController,
    AccountDataController,
    AuditLogController,
    RoleController,
    AccountController,
  ],
  providers: [
    SendEmailOtpHandler,
    VerifyEmailOtpHandler,
    RefreshTokenHandler,
    GoogleLoginHandler,
    LogoutHandler,
    GetMeHandler,
    GetMyAccessHandler,
    ListAuditLogsHandler,
    CreateRoleHandler,
    UpdateRoleHandler,
    DeleteRoleHandler,
    AssignRoleHandler,
    UnassignRoleHandler,
    ListPermissionsHandler,
    ListRolesHandler,
    ListStaffHandler,
    ListAccountsHandler,
    GetAccountHandler,
    ViewAccountContactHandler,
    UpdateAccountHandler,
    LockAccountHandler,
    UnlockAccountHandler,
    RevokeAccountSessionsHandler,
    ListSessionsHandler,
    RevokeSessionHandler,
    RevokeOtherSessionsHandler,
    SignInService,
    ExpiredSessionCleanupJob,
    UpdateProfileHandler,
    UpdateTimeZoneHandler,
    UpdateLanguageHandler,
    HashingService,
    TokenService,
    GoogleAuthService,
    JwtStrategy,
    IamEmailService,
    AccountDataService,
    {
      provide: USER_REPOSITORY,
      useClass: UserRepository,
    },
    {
      provide: SESSION_REPOSITORY,
      useClass: SessionRepository,
    },
    {
      provide: ACCOUNT_ACCESS_REPOSITORY,
      useClass: AccountAccessRepository,
    },
    {
      provide: ACCESS_CHANGE_REPOSITORY,
      useClass: AccessChangeRepository,
    },
    {
      provide: ROLE_QUERY_REPOSITORY,
      useClass: RoleQueryRepository,
    },
    {
      provide: ACCOUNT_REPOSITORY,
      useClass: AccountRepository,
    },
    {
      provide: AUDIT_LOG_REPOSITORY,
      useClass: AuditLogRepository,
    },
    {
      provide: OTP_REPOSITORY,
      useClass: OtpRepository,
    },
    TypedConfigService,
  ],
})
export class IamModule {}
