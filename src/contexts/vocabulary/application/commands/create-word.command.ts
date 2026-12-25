import type { WordInput } from '../../domain/edit-word';

export class CreateWordCommand {
  constructor(public readonly input: WordInput) {}
}
