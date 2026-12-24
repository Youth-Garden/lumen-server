export class ResetWordCommand {
  constructor(
    public readonly userId: string,
    public readonly wordId: string,
  ) {}
}
