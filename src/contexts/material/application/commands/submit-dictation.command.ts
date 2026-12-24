export interface DictationAnswer {
  transcriptId: string;
  userInput: string;
}

export class SubmitDictationCommand {
  constructor(
    public readonly userId: string,
    public readonly materialId: string,
    public readonly answers: DictationAnswer[],
  ) {}
}
