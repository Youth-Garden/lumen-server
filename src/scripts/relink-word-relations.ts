import type { EntityManager } from 'typeorm';

export async function relinkWordRelations(
  manager: EntityManager,
): Promise<number> {
  const [, affected] = await manager.query<[unknown[], number]>(`
    UPDATE vocab_word_relations r
    SET "targetWordId" = w.id
    FROM vocab_words w
    WHERE lower(w.term) = lower(r."targetTerm")
      AND r."targetWordId" IS NULL;
  `);
  return affected;
}
