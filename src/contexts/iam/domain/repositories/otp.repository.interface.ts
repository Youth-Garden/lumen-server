export interface IOtpRepository {
  save(email: string, otpHash: string): Promise<void>;
  /** Uses up one attempt. Returns null when no code is active or none is left. */
  consumeAttempt(email: string): Promise<string | null>;
  /** Removes the code only if it is still the given one. */
  revoke(email: string, otpHash: string): Promise<boolean>;
}

export const OTP_REPOSITORY = Symbol('OTP_REPOSITORY');
