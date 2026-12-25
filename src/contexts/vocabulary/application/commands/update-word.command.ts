import type { WordInput } from '../../domain/edit-word';

export class UpdateWordCommand {
  constructor(
    public readonly wordId: string,
    public readonly version: number,
    public readonly input: WordInput,
  ) {}
}
