import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { VerifyEmailOtpCommand } from './verify-email-otp.command';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import type { IOtpRepository } from '../../domain/repositories/otp.repository.interface';
import { OTP_REPOSITORY } from '../../domain/repositories/otp.repository.interface';
import {
  TokenService,
  HashingService,
} from '../../../../shared/application/services';
import { AuthProvider } from '../../domain/enums/auth-provider.enum';
import { Role } from '../../domain/enums/role.enum';
import { AppException } from '../../../../shared/domain/exceptions';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import { User } from '../../domain/entities/user.entity';
import { AuthTokensResponseDto } from '../responses/auth-tokens.response.dto';

@CommandHandler(VerifyEmailOtpCommand)
export class VerifyEmailOtpHandler implements ICommandHandler<
  VerifyEmailOtpCommand,
  AuthTokensResponseDto
> {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    private readonly tokenService: TokenService,
    private readonly hashingService: HashingService,
    @Inject(OTP_REPOSITORY) private readonly otpRepository: IOtpRepository,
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
      user = await this.userRepository.save(
        User.create(email, AuthProvider.EMAIL, null, Role.USER, null),
      );
    }

    const accessToken = this.tokenService.generateAccessToken(
      user.id,
      user.role,
    );
    const refreshToken = this.tokenService.generateRefreshToken(user.id);

    // Expires in 7 days
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.userRepository.createSession(
      user.id,
      refreshToken,
      expiresAt,
      command.userAgent,
      command.ipAddress,
    );

    return new AuthTokensResponseDto(accessToken, refreshToken, user);
  }
}
