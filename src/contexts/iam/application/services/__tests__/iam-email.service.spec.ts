import { Logger } from '@nestjs/common';
import { Locale } from '../../../../../shared/domain/types/translation.type';
import { AppConfig } from '../../../../../shared/infrastructure/config';
import { TypedConfigService } from '../../../../../shared/infrastructure/config';
import { EmailService } from '../../../../../shared/infrastructure/mail/email.service';
import { IamEmailService } from '../iam-email.service';

describe('IamEmailService', () => {
  const send = jest.fn();
  const logged: string[] = [];

  beforeEach(() => {
    send.mockReset().mockResolvedValue({ success: true });
    logged.length = 0;
    for (const level of ['log', 'warn', 'error', 'debug'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((message: unknown) => {
          logged.push(String(message));
        });
    }
  });

  afterEach(() => jest.restoreAllMocks());

  const create = (nodeEnv: AppConfig['nodeEnv'], apiKey?: string) =>
    new IamEmailService(
      { send } as Partial<EmailService> as EmailService,
      {
        app: { nodeEnv },
        infrastructure: { resend: { apiKey } },
      } as TypedConfigService,
    );
  const sendCode = (service: IamEmailService) =>
    service.sendOtpEmail('learner@example.com', '123456', Locale.VI);

  it.each([undefined, ''])(
    'should log the code instead of emailing it in development when the key is %p',
    async (apiKey) => {
      await sendCode(create('development', apiKey));

      expect(send).not.toHaveBeenCalled();
      expect(logged.join('\n')).toContain('123456');
      expect(logged.join('\n')).not.toContain('learner@example.com');
    },
  );

  it('should email the code and never log it when a key is set', async () => {
    await sendCode(create('development', 're_key'));

    expect(send).toHaveBeenCalledTimes(1);
    expect(logged.join('\n')).not.toContain('123456');
  });

  it.each(['production', 'staging', 'test'] as const)(
    'should never log the code in %s, even without a key',
    async (nodeEnv) => {
      await sendCode(create(nodeEnv));

      expect(send).toHaveBeenCalledTimes(1);
      expect(logged.join('\n')).not.toContain('123456');
    },
  );

  it.each([
    [Locale.VI, 'Mã đăng nhập Lumen', 'Mã dùng được trong 5 phút'],
    [Locale.EN, 'Your Lumen sign-in code', 'The code works for 5 minutes'],
  ])(
    'should write the %s email without the address or the code in the subject',
    async (language, subject, expiry) => {
      await create('production', 're_key').sendOtpEmail(
        'learner@example.com',
        '123456',
        language,
      );

      const [{ to, ...email }] = send.mock.calls[0] as [
        { to: string; subject: string; data: { expiry: string } },
      ];
      expect(to).toBe('learner@example.com');
      expect(email.subject).toBe(subject);
      expect(email.data.expiry).toContain(expiry);
      expect(JSON.stringify(email)).not.toContain('learner');
    },
  );

  it('should throw 503 when the email is not accepted', async () => {
    send.mockResolvedValue({ success: false });

    await expect(
      sendCode(create('production', 're_key')),
    ).rejects.toMatchObject({
      code: 'AUTH_EMAIL_SEND_FAILED',
      httpStatus: 503,
    });
  });
});
