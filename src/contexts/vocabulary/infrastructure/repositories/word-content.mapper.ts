import { sortByOrderIndex } from '../../application/responses/word-definition.response.dto';
import type {
  DefinitionContent,
  RelatedWord,
  WordContent,
} from '../../domain/word-content';
import type { DefinitionEntity } from '../entities/definition.entity';
import type { WordEntity } from '../entities/word.entity';
import {
  type WordRelationEntity,
  WordRelationType,
} from '../entities/word-relation.entity';

export function toWordContent(word: WordEntity): WordContent {
  return {
    id: word.id,
    version: word.version,
    term: word.term,
    phoneticUs: word.phoneticUs,
    phoneticUk: word.phoneticUk,
    audioUsUrl: word.audioUsUrl,
    audioUkUrl: word.audioUkUrl,
    cefrLevel: word.cefrLevel,
    imageUrl: word.imageUrl,
    sources: word.sources,
    definitions: sortByOrderIndex(word.definitions).map(toDefinitionContent),
  };
}

function toDefinitionContent(definition: DefinitionEntity): DefinitionContent {
  return {
    id: definition.id,
    partOfSpeech: definition.partOfSpeech,
    definition: definition.definition,
    source: definition.source,
    sourceRef: definition.sourceRef,
    translationSource: definition.translationSource,
    translationStatus: definition.translationStatus,
    reviewReason: definition.reviewReason,
    pronunciation: definition.pronunciation,
    synonyms: toRelatedWords(definition.relations, WordRelationType.SYNONYM),
    antonyms: toRelatedWords(definition.relations, WordRelationType.ANTONYM),
    examples: sortByOrderIndex(definition.examples).map((example) => ({
      id: example.id,
      sentence: example.sentence,
      source: example.source,
      sourceRef: example.sourceRef,
      attribution: example.attribution,
      translationStatus: example.translationStatus,
      reviewReason: example.reviewReason,
    })),
  };
}

function toRelatedWords(
  relations: WordRelationEntity[],
  type: WordRelationType,
): RelatedWord[] {
  return relations
    .filter(({ relationType }) => relationType === type)
    .sort(
      (a, b) =>
        a.displayOrder - b.displayOrder ||
        a.targetTerm.localeCompare(b.targetTerm),
    )
    .map(({ targetWordId, targetTerm }) => ({
      id: targetWordId,
      term: targetTerm,
    }));
}
