import type { SelectQueryBuilder } from 'typeorm';
import { TranslationStatus } from '../../../../shared/constants/enums';
import {
  type AdminWordFilter,
  MissingItem,
  NO_LEVEL,
} from '../../application/ports/admin-word.repository';
import type { WordEntity } from '../entities/word.entity';

/** From the one that needs most attention to the one that needs least. */
const STATUS_ORDER = [
  TranslationStatus.AI_REJECTED,
  TranslationStatus.AI_UNREVIEWED,
  TranslationStatus.HUMAN_REVIEWED,
  TranslationStatus.SOURCED,
];
const STATUS_ARRAY = `ARRAY['${STATUS_ORDER.join("','")}']`;
const rankOf = (column: string) =>
  `array_position(${STATUS_ARRAY}, ${column}::text)`;

const CONTENT = `(
  SELECT definition."wordId",
    COUNT(example.id)::int AS "exampleCount",
    MIN(LEAST(${rankOf('definition."translationStatus"')}, ${rankOf('example."translationStatus"')})) AS "statusRank"
  FROM vocab_definitions definition
  LEFT JOIN vocab_examples example ON example."definitionId" = definition.id
  GROUP BY definition."wordId"
)`;

export const TRANSLATION_STATUS = `(${STATUS_ARRAY})[content."statusRank"]`;

const isEmpty = (column: string) => `COALESCE(${column}, '') = ''`;

export const MISSING_CONDITIONS: Record<MissingItem, string> = {
  [MissingItem.IPA]: `(${isEmpty('word.phoneticUs')} OR ${isEmpty('word.phoneticUk')})`,
  [MissingItem.AUDIO]: `(${isEmpty('word.audioUsUrl')} OR ${isEmpty('word.audioUkUrl')})`,
  [MissingItem.IMAGE]: isEmpty('word.imageUrl'),
  [MissingItem.DEFINITION]: 'content."wordId" IS NULL',
  [MissingItem.EXAMPLE]: 'COALESCE(content."exampleCount", 0) = 0',
  [MissingItem.CEFR]: isEmpty('word.cefrLevel'),
};

const toPattern = (search: string) =>
  `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;

/** Applies the filter of the admin word list to a query on words as `word`. */
export function filterAdminWords(
  query: SelectQueryBuilder<WordEntity>,
  { search, level, status, missing, folderId, topicId }: AdminWordFilter,
): SelectQueryBuilder<WordEntity> {
  query.leftJoin(CONTENT, 'content', 'content."wordId" = word.id');
  if (search) {
    query.andWhere(
      `(word.term ILIKE :pattern OR word.id IN (
        SELECT "wordId" FROM vocab_definitions WHERE definition->>'vi' ILIKE :pattern))`,
      { pattern: toPattern(search) },
    );
  }
  if (level?.length) {
    query.andWhere(
      `COALESCE(NULLIF(word.cefrLevel, ''), :noLevel) IN (:...level)`,
      { noLevel: NO_LEVEL, level },
    );
  }
  if (status?.length) {
    query.andWhere(`${TRANSLATION_STATUS} IN (:...status)`, { status });
  }
  if (missing?.length) {
    query.andWhere(
      `(${missing.map((item) => MISSING_CONDITIONS[item]).join(' OR ')})`,
    );
  }
  if (folderId ?? topicId) {
    const conditions = [
      'folder."isSystem"',
      ...(folderId ? ['card."folderId" = :folderId'] : []),
      ...(topicId ? ['card."topicId" = :topicId'] : []),
    ];
    query.andWhere(
      `word.id IN (
        SELECT card."wordId" FROM vocab_flashcards card
        JOIN vocab_folders folder ON folder.id = card."folderId"
        WHERE ${conditions.join(' AND ')})`,
      { folderId, topicId },
    );
  }
  return query;
}
