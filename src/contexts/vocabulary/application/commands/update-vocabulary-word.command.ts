import type { DefinitionInput } from './definition-input';

export class UpdateVocabularyWordCommand {
  constructor(
    public readonly wordId: string,
    public readonly term?: string,
    public readonly phonetic?: string | null,
    public readonly audioUrl?: string | null,
    public readonly cefrLevel?: string | null,
    public readonly definitions?: DefinitionInput[],
    public readonly audioUsUrl?: string | null,
    public readonly audioUkUrl?: string | null,
    public readonly phoneticUs?: string | null,
    public readonly phoneticUk?: string | null,
  ) {}
}
