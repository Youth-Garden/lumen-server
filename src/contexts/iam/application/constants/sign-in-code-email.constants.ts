import { Locale } from '../../../../shared/domain/types/translation.type';

interface SignInCodeEmailTexts {
  subject: string;
  heading: string;
  instruction: string;
  expiry: (minutes: number) => string;
  safety: string;
  notRequested: string;
}

export const SIGN_IN_CODE_EMAIL_TEXTS: Record<Locale, SignInCodeEmailTexts> = {
  [Locale.VI]: {
    subject: 'Mã đăng nhập Lumen',
    heading: 'Mã đăng nhập của bạn',
    instruction: 'Nhập mã này ở trang đăng nhập Lumen:',
    expiry: (minutes) =>
      `Mã dùng được trong ${minutes} phút và chỉ dùng một lần.`,
    safety: 'Đừng đưa mã này cho ai. Lumen không bao giờ hỏi mã của bạn.',
    notRequested: 'Nếu bạn không yêu cầu mã, hãy bỏ qua email này.',
  },
  [Locale.EN]: {
    subject: 'Your Lumen sign-in code',
    heading: 'Your sign-in code',
    instruction: 'Enter this code on the Lumen sign-in page:',
    expiry: (minutes) => `The code works for ${minutes} minutes and only once.`,
    safety: 'Do not share this code. Lumen will never ask you for it.',
    notRequested: 'If you did not ask for a code, ignore this email.',
  },
};
