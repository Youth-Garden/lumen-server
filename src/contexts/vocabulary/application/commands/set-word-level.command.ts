import type { CefrLevel } from '../../domain/types/cefr-level';
import type { WordSelection } from '../ports/admin-word.repository';

export class SetWordLevelCommand {
  constructor(
    public readonly selection: WordSelection,
    public readonly level: CefrLevel | null,
  ) {}
}
