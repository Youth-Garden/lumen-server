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
import { UpdateProfileHandler } from './application/commands/update-profile.handler';
import { UpdateTimeZoneHandler } from './application/commands/update-time-zone.handler';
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
  controllers: [IamController, AuditLogController],
  providers: [
    SendEmailOtpHandler,
    VerifyEmailOtpHandler,
    RefreshTokenHandler,
    GoogleLoginHandler,
    LogoutHandler,
    GetMeHandler,
    GetMyAccessHandler,
    ListAuditLogsHandler,
    ListSessionsHandler,
    UpdateProfileHandler,
    UpdateTimeZoneHandler,
    HashingService,
    TokenService,
    GoogleAuthService,
    JwtStrategy,
    IamEmailService,
    {
      provide: USER_REPOSITORY,
      useClass: UserRepository,
    },
    {
      provide: ACCOUNT_ACCESS_REPOSITORY,
      useClass: AccountAccessRepository,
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
