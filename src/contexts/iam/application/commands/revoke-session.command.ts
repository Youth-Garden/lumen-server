export class RevokeSessionCommand {
  constructor(
    public readonly userId: string,
    public readonly currentSessionId: string,
    public readonly sessionId: string,
  ) {}
}
