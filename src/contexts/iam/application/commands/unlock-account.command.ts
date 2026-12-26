export class UnlockAccountCommand {
  constructor(
    public readonly callerId: string,
    public readonly userId: string,
  ) {}
}
