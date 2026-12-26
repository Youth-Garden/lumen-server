import { Injectable, Logger } from '@nestjs/common';
import { AppException } from '../../../../shared/domain/exceptions';
import { TypedConfigService } from '../../../../shared/infrastructure/config';
import { EmailService } from '../../../../shared/infrastructure/mail/email.service';
import { OTP_TTL_SECONDS } from '../../domain/constants/otp.constants';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { SIGN_IN_CODE_EMAIL_TEXTS } from '../constants/sign-in-code-email.constants';
import { AuthEx } from '../../domain/exceptions/auth.exception';

@Injectable()
export class IamEmailService {
  private readonly logger = new Logger(IamEmailService.name);

  constructor(
    private readonly emailService: EmailService,
    private readonly configService: TypedConfigService,
  ) {}

  async sendOtpEmail(
    email: string,
    otp: string,
    language: Locale,
  ): Promise<void> {
    const { app, infrastructure } = this.configService;
    if (app.nodeEnv === 'development' && !infrastructure.resend.apiKey) {
      this.logger.warn(`RESEND_API_KEY is not set. Local login code: ${otp}`);
      return;
    }

    const { subject, expiry, ...texts } = SIGN_IN_CODE_EMAIL_TEXTS[language];
    const result = await this.emailService.send({
      to: email,
      templateName: 'verify-email',
      subject,
      data: {
        ...texts,
        language,
        code: otp,
        expiry: expiry(OTP_TTL_SECONDS / 60),
      },
    });
    if (!result.success) throw new AppException(AuthEx.EmailSendFailed);
  }
}
