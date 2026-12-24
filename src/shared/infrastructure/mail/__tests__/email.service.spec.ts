import { Logger } from '@nestjs/common';
import { TypedConfigService } from '../../config';
import { EmailService } from '../email.service';

const mockSend = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn(() => ({ emails: { send: mockSend } })),
}));

const ADDRESS = 'learner@example.com';

describe('EmailService', () => {
  const logged: string[] = [];
  let service: EmailService;

  beforeEach(() => {
    mockSend.mockReset();
    logged.length = 0;
    for (const level of ['log', 'warn', 'error', 'debug'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args: unknown[]) => {
          logged.push(`${level} ${args.map(String).join(' ')}`);
        });
    }
    service = new EmailService({
      infrastructure: { resend: { apiKey: 're_key' } },
    } as TypedConfigService);
    service.onModuleInit();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const send = () =>
    service.send({
      to: ADDRESS,
      templateName: 'verify-email',
      subject: 'Code',
      data: {
        name: 'learner',
        verificationLink: '123456',
        expiresInMinutes: 5,
      },
    });

  it('should start without warnings', () => {
    expect(logged.filter((line) => line.startsWith('warn'))).toEqual([]);
  });

  it('should send the rendered template when Resend accepts it', async () => {
    mockSend.mockResolvedValue({ data: { id: '1' }, error: null });

    await expect(send()).resolves.toEqual({ success: true });

    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ADDRESS,
        html: expect.stringContaining('123456') as string,
      }),
    );
    expect(logged.join('\n')).not.toContain(ADDRESS);
  });

  it.each([
    [
      'returns an error',
      () =>
        mockSend.mockResolvedValue({
          data: null,
          error: { message: `Only ${ADDRESS} can receive test emails` },
        }),
    ],
    [
      'throws',
      () => mockSend.mockRejectedValue(new Error(`refused ${ADDRESS}`)),
    ],
  ])(
    'should fail without logging the address when Resend %s',
    async (_l, arrange) => {
      arrange();

      await expect(send()).resolves.toEqual({ success: false });

      expect(logged.some((line) => line.startsWith('error'))).toBe(true);
      expect(logged.join('\n')).not.toContain(ADDRESS);
    },
  );

  it('should fail after ten seconds when Resend does not answer', async () => {
    jest.useFakeTimers();
    mockSend.mockReturnValue(new Promise(() => undefined));
    const settled = jest.fn();
    const result = send();
    void result.then(settled);

    await jest.advanceTimersByTimeAsync(9_999);
    expect(settled).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);

    await expect(result).resolves.toEqual({ success: false });
  });
});
