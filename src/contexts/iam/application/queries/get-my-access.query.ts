export class GetMyAccessQuery {
  constructor(
    public readonly userId: string,
    public readonly sessionId: string,
  ) {}
}
