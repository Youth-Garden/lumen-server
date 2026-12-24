import { VocabularyExample } from './vocabulary-example.entity';
import { VocabularyWordRelation } from './vocabulary-word-relation.entity';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { DefinitionPronunciation } from '../definition-pronunciation';
import type { TranslationStatus } from '../../../../shared/constants/enums';

export class VocabularyDefinition {
  constructor(
    public readonly id: string,
    public readonly partOfSpeech: string,
    public readonly definition: I18nString,
    public readonly orderIndex: number,
    public readonly translationStatus: TranslationStatus | null = null,
    public readonly pronunciation: DefinitionPronunciation | null = null,
    private _examples: VocabularyExample[] = [],
    private _relations: VocabularyWordRelation[] = [],
  ) {}

  get examples(): VocabularyExample[] {
    return this._examples;
  }

  get relations(): VocabularyWordRelation[] {
    return this._relations;
  }

  addExample(example: VocabularyExample): void {
    this._examples.push(example);
  }

  addRelation(relation: VocabularyWordRelation): void {
    this._relations.push(relation);
  }
}
