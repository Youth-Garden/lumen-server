import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { FlashcardEntity } from '../entities/flashcard.entity';

/** SQL counterpart of Folder.isVisibleTo. Requires a :userId parameter. */
export const visibleFolderCondition = (alias: string): string =>
  `(${alias}.authorId = :userId OR ${alias}.category IS NOT NULL OR ${alias}.isSystem = true)`;

/** Words with a card in a visible folder. Requires a :userId parameter. */
export const selectVisibleWordIds = <T extends ObjectLiteral>(
  query: SelectQueryBuilder<T>,
): string =>
  query
    .subQuery()
    .select('flashcard.wordId')
    .from(FlashcardEntity, 'flashcard')
    .innerJoin('flashcard.folder', 'folder')
    .where(visibleFolderCondition('folder'))
    .getQuery();
