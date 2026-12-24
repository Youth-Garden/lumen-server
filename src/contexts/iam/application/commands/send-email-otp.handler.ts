import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { randomInt } from 'crypto';
import { HashingService } from '../../../../shared/application/services';
import { OTP_REPOSITORY } from '../../domain/repositories/otp.repository.interface';
import type { IOtpRepository } from '../../domain/repositories/otp.repository.interface';
import { IamEmailService } from '../services/iam-email.service';
import { SendEmailOtpCommand } from './send-email-otp.command';

@CommandHandler(SendEmailOtpCommand)
export class SendEmailOtpHandler implements ICommandHandler<
  SendEmailOtpCommand,
  void
> {
  constructor(
    private readonly hashingService: HashingService,
    @Inject(OTP_REPOSITORY) private readonly otpRepository: IOtpRepository,
    private readonly iamEmailService: IamEmailService,
  ) {}

  async execute(command: SendEmailOtpCommand): Promise<void> {
    const email = command.email.toLowerCase();

    const otp = randomInt(100_000, 1_000_000).toString();
    const otpHash = await this.hashingService.hash(otp);
    await this.otpRepository.save(email, otpHash);

    const name = email.split('@')[0] || email;
    try {
      await this.iamEmailService.sendOtpEmail(email, name, otp);
    } catch (error) {
      await this.otpRepository.revoke(email, otpHash);
      throw error;
    }
  }
}
