import { Injectable, Logger } from '@nestjs/common';
import { AppException } from '../../../../shared/domain/exceptions';
import { TypedConfigService } from '../../../../shared/infrastructure/config';
import { EmailService } from '../../../../shared/infrastructure/mail/email.service';
import { OTP_TTL_SECONDS } from '../../domain/constants/otp.constants';
import { AuthEx } from '../../domain/exceptions/auth.exception';

@Injectable()
export class IamEmailService {
  private readonly logger = new Logger(IamEmailService.name);

  constructor(
    private readonly emailService: EmailService,
    private readonly configService: TypedConfigService,
  ) {}

  async sendOtpEmail(email: string, name: string, otp: string): Promise<void> {
    const { app, infrastructure } = this.configService;
    if (app.nodeEnv === 'development' && !infrastructure.resend.apiKey) {
      this.logger.warn(`RESEND_API_KEY is not set. Local login code: ${otp}`);
      return;
    }

    const result = await this.emailService.send({
      to: email,
      templateName: 'verify-email',
      subject: 'Your Lumen Verification Code',
      data: {
        name,
        verificationLink: otp,
        expiresInMinutes: OTP_TTL_SECONDS / 60,
      },
    });
    if (!result.success) throw new AppException(AuthEx.EmailSendFailed);
  }
}
