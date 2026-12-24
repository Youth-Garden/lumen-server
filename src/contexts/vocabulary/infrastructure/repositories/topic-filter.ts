import { isUUID } from 'class-validator';
import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

/** Keeps the cards of one topic, given by id or name. */
export function filterByTopic<T extends ObjectLiteral>(
  query: SelectQueryBuilder<T>,
  folderId: string,
  topic: string,
): void {
  if (isUUID(topic)) {
    query.andWhere('flashcard.topicId = :topic', { topic });
    return;
  }
  query.andWhere(
    `flashcard.topicId IN (
        SELECT t.id FROM vocab_topics t
        WHERE t."folderId" = :folderId
          AND (t.name->>'en' = :topic OR t.name->>'vi' = :topic)
      )`,
    { topic, folderId },
  );
}
