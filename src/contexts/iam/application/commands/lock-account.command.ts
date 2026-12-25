import type { LockReason } from '../../domain/enums/lock-reason.enum';

export class LockAccountCommand {
  constructor(
    public readonly callerId: string,
    public readonly userId: string,
    public readonly reason: LockReason,
  ) {}
}
