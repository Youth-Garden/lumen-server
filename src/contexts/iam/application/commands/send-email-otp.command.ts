import { Locale } from '../../../../shared/domain/types/translation.type';

export class SendEmailOtpCommand {
  constructor(
    public readonly email: string,
    public readonly language: Locale = Locale.VI,
  ) {}
}
