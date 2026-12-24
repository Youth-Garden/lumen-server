export class RevokeOtherSessionsCommand {
  constructor(
    public readonly userId: string,
    public readonly currentSessionId: string,
  ) {}
}
