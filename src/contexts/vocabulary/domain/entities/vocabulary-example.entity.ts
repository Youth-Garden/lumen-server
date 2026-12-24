import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { TranslationStatus } from '../../../../shared/constants/enums';
import type { ExampleAttribution } from '../types/word-source.type';

export class VocabularyExample {
  constructor(
    public readonly id: string,
    public readonly sentence: I18nString,
    public readonly orderIndex: number,
    public readonly translationStatus: TranslationStatus | null = null,
    public readonly source: string | null = null,
    public readonly sourceRef: string | null = null,
    public readonly attribution: ExampleAttribution | null = null,
  ) {}
}
