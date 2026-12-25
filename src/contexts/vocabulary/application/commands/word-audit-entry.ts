import {
  AuditTargetType,
  type AuditEntry,
  type AuditSnapshot,
} from '../../../../shared/application/ports/audit-log.writer';
import type { Permission } from '../../../../shared/constants/enums';
import type { RelatedWord, WordContent } from '../../domain/word-content';

export function toWordAuditEntry(
  action: Permission,
  before: WordContent | null,
  after: WordContent,
): AuditEntry {
  return {
    action,
    targetType: AuditTargetType.WORD,
    targetId: after.id,
    targetLabel: after.term,
    before: before && toWordAuditSnapshot(before),
    after: toWordAuditSnapshot(after),
  };
}

const toTerms = (words: RelatedWord[]) => words.map(({ term }) => term);

export function toWordAuditSnapshot(word: WordContent): AuditSnapshot {
  return {
    term: word.term,
    phoneticUs: word.phoneticUs,
    phoneticUk: word.phoneticUk,
    audioUsUrl: word.audioUsUrl,
    audioUkUrl: word.audioUkUrl,
    cefrLevel: word.cefrLevel,
    isCefrEstimated: word.sources?.cefrLevel?.estimated === true,
    imageUrl: word.imageUrl,
    definitions: word.definitions.map((definition) => ({
      partOfSpeech: definition.partOfSpeech,
      definition: definition.definition,
      pronunciation: definition.pronunciation,
      synonyms: toTerms(definition.synonyms),
      antonyms: toTerms(definition.antonyms),
      examples: definition.examples.map(({ sentence }) => sentence),
    })),
  };
}
