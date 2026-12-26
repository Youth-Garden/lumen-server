export class BulkDeleteWordsCommand {
  constructor(
    public readonly wordIds: string[],
    public readonly expectedLearners: number,
  ) {}
}
