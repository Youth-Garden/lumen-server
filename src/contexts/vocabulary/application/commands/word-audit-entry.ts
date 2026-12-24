import {
  AuditTargetType,
  type AuditEntry,
  type AuditSnapshot,
} from '../../../../shared/application/ports/audit-log.writer';
import type { Permission } from '../../../../shared/constants/enums';
import type { VocabularyWord } from '../../domain/aggregates/vocabulary-word.aggregate';

export function toWordAuditEntry(
  action: Permission,
  word: VocabularyWord,
  before: AuditSnapshot | null,
  after: AuditSnapshot | null,
): AuditEntry {
  return {
    action,
    targetType: AuditTargetType.WORD,
    targetId: word.id,
    targetLabel: word.term,
    before,
    after,
  };
}

export function toWordAuditSnapshot(word: VocabularyWord): AuditSnapshot {
  return {
    term: word.term,
    phonetic: word.phonetic,
    phoneticUs: word.phoneticUs,
    phoneticUk: word.phoneticUk,
    audioUrl: word.audioUrl,
    audioUsUrl: word.audioUsUrl,
    audioUkUrl: word.audioUkUrl,
    cefrLevel: word.cefrLevel,
    imageUrl: word.imageUrl,
    definitions: word.definitions.map((definition) => ({
      partOfSpeech: definition.partOfSpeech,
      definition: definition.definition,
      pronunciation: definition.pronunciation,
      examples: definition.examples.map(({ sentence }) => sentence),
    })),
  };
}
