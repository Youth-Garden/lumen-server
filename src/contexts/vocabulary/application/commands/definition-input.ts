import { randomUUID } from 'crypto';
import {
  editPronunciation,
  type PronunciationFields,
} from '../../domain/definition-pronunciation';
import { VocabularyDefinition } from '../../domain/entities/vocabulary-definition.entity';
import { VocabularyExample } from '../../domain/entities/vocabulary-example.entity';

export interface DefinitionInput {
  partOfSpeech: string;
  definitionEn: string;
  translationVi: string;
  pronunciation?: PronunciationFields | null;
  examples: Array<{
    sentenceEn: string;
    translationVi: string;
  }>;
}

export function toDefinitions(
  inputs: DefinitionInput[],
  current: VocabularyDefinition[],
): VocabularyDefinition[] {
  const previous = current.flatMap(({ pronunciation }) => pronunciation ?? []);

  return inputs.map(
    (input, index) =>
      new VocabularyDefinition(
        randomUUID(),
        input.partOfSpeech,
        { en: input.definitionEn, vi: input.translationVi },
        index,
        null,
        input.pronunciation
          ? editPronunciation(input.pronunciation, previous)
          : null,
        input.examples.map(
          (example, exampleIndex) =>
            new VocabularyExample(
              randomUUID(),
              { en: example.sentenceEn, vi: example.translationVi },
              exampleIndex,
            ),
        ),
      ),
  );
}
