import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject, Optional } from '@nestjs/common';
import { VerifyEmailOtpCommand } from './verify-email-otp.command';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import type { IOtpRepository } from '../../domain/repositories/otp.repository.interface';
import { OTP_REPOSITORY } from '../../domain/repositories/otp.repository.interface';
import {
  APP_SETTING_REPOSITORY,
  type IAppSettingRepository,
} from '../../../setting/application/ports/app-setting.repository';
import { HashingService } from '../../../../shared/application/services';
import { AuthProvider } from '../../domain/enums/auth-provider.enum';
import { AppException } from '../../../../shared/domain/exceptions';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import { User } from '../../domain/entities/user.entity';
import { SignInService } from '../services/sign-in.service';
import { AuthTokensResponseDto } from '../responses/auth-tokens.response.dto';

@CommandHandler(VerifyEmailOtpCommand)
export class VerifyEmailOtpHandler implements ICommandHandler<
  VerifyEmailOtpCommand,
  AuthTokensResponseDto
> {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    private readonly signInService: SignInService,
    private readonly hashingService: HashingService,
    @Inject(OTP_REPOSITORY) private readonly otpRepository: IOtpRepository,
    @Optional()
    @Inject(APP_SETTING_REPOSITORY)
    private readonly appSettings?: IAppSettingRepository,
  ) {}

  async execute(
    command: VerifyEmailOtpCommand,
  ): Promise<AuthTokensResponseDto> {
    const email = command.email.toLowerCase();

    const otpHash = await this.otpRepository.consumeAttempt(email);
    if (!otpHash) {
      throw new AppException(AuthEx.InvalidCredentials);
    }

    const isOtpValid = await this.hashingService.compare(command.otp, otpHash);
    if (!isOtpValid) {
      throw new AppException(AuthEx.InvalidCredentials);
    }

    // Only one of several parallel requests with the right code may log in.
    if (!(await this.otpRepository.revoke(email, otpHash))) {
      throw new AppException(AuthEx.InvalidCredentials);
    }

    let user = await this.userRepository.findByEmail(email);
    if (!user) {
      if (this.appSettings && !(await this.appSettings.isRegistrationOpen())) {
        throw new AppException(AuthEx.RegistrationClosed);
      }
      user = await this.userRepository.save(
        User.create(email, AuthProvider.EMAIL),
      );
    }
    return this.signInService.signIn(
      user,
      command.userAgent,
      command.ipAddress,
    );
  }
}
