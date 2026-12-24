-- Migration 0003: Store data sources, translation status and display order for
-- words, and make terms unique regardless of letter case.

DO $$
DECLARE
  duplicates text;
BEGIN
  SELECT string_agg(terms, '; ' ORDER BY terms)
  INTO duplicates
  FROM (
    SELECT string_agg(term, ', ' ORDER BY term) AS terms
    FROM vocab_words
    GROUP BY lower(term)
    HAVING count(*) > 1
  ) AS groups;

  IF duplicates IS NOT NULL THEN
    RAISE EXCEPTION 'vocab_words has terms that differ only by letter case: %. Merge or rename them, then run the migration again.', duplicates;
  END IF;
END
$$;

ALTER TABLE "vocab_words" DROP CONSTRAINT "UQ_6afd00ffd8f1de4b573e5b9046e";
CREATE UNIQUE INDEX "uq_words_term_lower" ON "vocab_words" (lower("term"));

ALTER TABLE "vocab_words"
  ADD COLUMN "frequencyRank" integer,
  ADD COLUMN "sources" jsonb;

ALTER TABLE "vocab_definitions"
  ADD COLUMN "orderIndex" integer NOT NULL DEFAULT 0,
  ADD COLUMN "source" character varying,
  ADD COLUMN "sourceRef" character varying,
  ADD COLUMN "translationSource" character varying,
  ADD COLUMN "translationStatus" character varying;
CREATE INDEX "idx_definition_source_ref" ON "vocab_definitions" ("sourceRef");

ALTER TABLE "vocab_examples"
  ADD COLUMN "orderIndex" integer NOT NULL DEFAULT 0,
  ADD COLUMN "source" character varying,
  ADD COLUMN "sourceRef" character varying,
  ADD COLUMN "attribution" jsonb,
  ADD COLUMN "translationStatus" character varying;
CREATE INDEX "idx_example_source_ref" ON "vocab_examples" ("sourceRef");
