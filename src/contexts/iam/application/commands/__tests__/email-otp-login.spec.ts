import RedisMock from 'ioredis-mock';
import { TokenService } from '../../../../../shared/application/services';
import { AppException } from '../../../../../shared/domain/exceptions';
import { Locale } from '../../../../../shared/domain/types/translation.type';
import { RedisService } from '../../../../../shared/infrastructure/redis/redis.service';
import { User } from '../../../domain/entities/user.entity';
import { AuthEx } from '../../../domain/exceptions/auth.exception';
import { ISessionRepository } from '../../../domain/repositories/session.repository.interface';
import { SignInService } from '../../services/sign-in.service';
import { IUserRepository } from '../../../domain/repositories/user.repository.interface';
import { OtpRepository } from '../../../infrastructure/repositories/otp.repository';
import { IamEmailService } from '../../services/iam-email.service';
import { SendEmailOtpCommand } from '../send-email-otp.command';
import { SendEmailOtpHandler } from '../send-email-otp.handler';
import { VerifyEmailOtpCommand } from '../verify-email-otp.command';
import { VerifyEmailOtpHandler } from '../verify-email-otp.handler';

const EMAIL = 'learner@example.com';

describe('Email OTP login', () => {
  const redis = new RedisMock();
  const sentCodes: string[] = [];
  const sendOtpEmail = jest.fn<Promise<void>, [string, string, Locale]>();
  let send: SendEmailOtpHandler;
  let verify: VerifyEmailOtpHandler;

  beforeEach(async () => {
    await redis.flushall();
    sentCodes.length = 0;
    sendOtpEmail.mockReset().mockImplementation((_email, otp) => {
      sentCodes.push(otp);
      return Promise.resolve();
    });

    const otpRepository = new OtpRepository({
      getClient: () => redis,
    } as Pick<RedisService, 'getClient'> as RedisService);
    const hashingService = {
      hash: (value: string) => Promise.resolve(`hash:${value}`),
      compare: (value: string, hash: string) =>
        Promise.resolve(hash === `hash:${value}`),
    };
    const userRepository: Partial<IUserRepository> = {
      findByEmail: () => Promise.resolve(User.create(EMAIL)),
    };
    const sessionRepository: Partial<ISessionRepository> = {
      create: () => Promise.resolve('session-1'),
    };
    const tokenService: Partial<TokenService> = {
      generateAccessToken: () => 'access',
      generateRefreshToken: () => 'refresh',
      getRefreshTokenExpiresAt: () => new Date(),
    };

    send = new SendEmailOtpHandler(hashingService, otpRepository, {
      sendOtpEmail,
    } as Partial<IamEmailService> as IamEmailService);
    verify = new VerifyEmailOtpHandler(
      userRepository as IUserRepository,
      new SignInService(
        sessionRepository as ISessionRepository,
        tokenService as TokenService,
      ),
      hashingService,
      otpRepository,
    );
  });

  afterAll(() => redis.quit());

  const requestCode = async (): Promise<string> => {
    await send.execute(new SendEmailOtpCommand('Learner@Example.com'));
    return sentCodes[sentCodes.length - 1];
  };
  const login = (otp: string) =>
    verify.execute(new VerifyEmailOtpCommand(EMAIL, otp));
  const wrongCodeFor = (otp: string) =>
    otp === '111111' ? '222222' : '111111';
  const invalid = new AppException(AuthEx.InvalidCredentials);

  it('should log in with the emailed 6-digit code', async () => {
    const code = await requestCode();

    expect(code).toMatch(/^\d{6}$/);
    await expect(login(code)).resolves.toMatchObject({ accessToken: 'access' });
    const ttl = await redis.ttl(`email-otp:${EMAIL}`);
    expect(ttl).toBe(-2);
  });

  it('should let the code expire after five minutes', async () => {
    await requestCode();

    const ttl = await redis.ttl(`email-otp:${EMAIL}`);
    expect(ttl).toBeGreaterThan(290);
    expect(ttl).toBeLessThanOrEqual(300);
  });

  it('should still accept the right code on the fifth attempt', async () => {
    const code = await requestCode();
    for (let attempt = 0; attempt < 4; attempt++) {
      await expect(login(wrongCodeFor(code))).rejects.toThrow(invalid);
    }

    await expect(login(code)).resolves.toBeDefined();
  });

  it('should reject the right code after five wrong attempts', async () => {
    const code = await requestCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(login(wrongCodeFor(code))).rejects.toThrow(invalid);
    }

    await expect(login(code)).rejects.toThrow(invalid);
  });

  it('should count wrong attempts that arrive at the same time', async () => {
    const code = await requestCode();
    await Promise.allSettled(
      Array.from({ length: 5 }, () => login(wrongCodeFor(code))),
    );

    await expect(login(code)).rejects.toThrow(invalid);
  });

  it('should count from zero again after a new code is sent', async () => {
    const oldCode = await requestCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(login(wrongCodeFor(oldCode))).rejects.toThrow(invalid);
    }

    const newCode = await requestCode();

    await expect(login(newCode)).resolves.toBeDefined();
  });

  it('should log in once when the right code is sent twice at the same time', async () => {
    const code = await requestCode();

    const results = await Promise.allSettled([login(code), login(code)]);

    expect(results.map(({ status }) => status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
  });

  it('should cancel the code when the email cannot be sent', async () => {
    let unsentCode = '';
    sendOtpEmail.mockImplementation((_email, otp) => {
      unsentCode = otp;
      return Promise.reject(new AppException(AuthEx.EmailSendFailed));
    });

    await expect(requestCode()).rejects.toMatchObject({
      code: 'AUTH_EMAIL_SEND_FAILED',
      httpStatus: 503,
    });

    await expect(login(unsentCode)).rejects.toThrow(invalid);
  });

  it('should keep a newer code when an older email fails late', async () => {
    let failOldEmail: () => void = () => undefined;
    sendOtpEmail.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          failOldEmail = () => reject(new AppException(AuthEx.EmailSendFailed));
        }),
    );
    const oldRequest = send.execute(new SendEmailOtpCommand(EMAIL));
    await new Promise((resolve) => setImmediate(resolve));
    const newCode = await requestCode();

    failOldEmail();
    await expect(oldRequest).rejects.toThrow(AppException);

    await expect(login(newCode)).resolves.toBeDefined();
  });
});
