import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../../shared/infrastructure/redis/redis.service';
import {
  OTP_MAX_ATTEMPTS,
  OTP_TTL_SECONDS,
} from '../../domain/constants/otp.constants';
import type { IOtpRepository } from '../../domain/repositories/otp.repository.interface';

// Scripts run atomically in Redis, so parallel requests cannot exceed the limit.
const SAVE_SCRIPT = `
redis.call('DEL', KEYS[1])
redis.call('HSET', KEYS[1], 'hash', ARGV[1], 'attempts', 0)
redis.call('EXPIRE', KEYS[1], ARGV[2])
`;

const CONSUME_ATTEMPT_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return nil end
if redis.call('HINCRBY', KEYS[1], 'attempts', 1) > tonumber(ARGV[1]) then
  redis.call('DEL', KEYS[1])
  return nil
end
return redis.call('HGET', KEYS[1], 'hash')
`;

const REVOKE_SCRIPT = `
if redis.call('HGET', KEYS[1], 'hash') ~= ARGV[1] then return 0 end
return redis.call('DEL', KEYS[1])
`;

@Injectable()
export class OtpRepository implements IOtpRepository {
  constructor(private readonly redisService: RedisService) {}

  async save(email: string, otpHash: string): Promise<void> {
    await this.redisService
      .getClient()
      .eval(SAVE_SCRIPT, 1, this.keyOf(email), otpHash, OTP_TTL_SECONDS);
  }

  async consumeAttempt(email: string): Promise<string | null> {
    const otpHash = await this.redisService
      .getClient()
      .eval(CONSUME_ATTEMPT_SCRIPT, 1, this.keyOf(email), OTP_MAX_ATTEMPTS);
    return typeof otpHash === 'string' ? otpHash : null;
  }

  async revoke(email: string, otpHash: string): Promise<boolean> {
    const removed = await this.redisService
      .getClient()
      .eval(REVOKE_SCRIPT, 1, this.keyOf(email), otpHash);
    return removed === 1;
  }

  private keyOf(email: string): string {
    return `email-otp:${email}`;
  }
}
