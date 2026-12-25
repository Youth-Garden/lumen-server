export class RevokeAccountSessionsCommand {
  constructor(
    public readonly callerId: string,
    public readonly userId: string,
  ) {}
}
