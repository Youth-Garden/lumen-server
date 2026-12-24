-- Migration 0007: Reload dictation lessons by a stable key, record where their
-- content comes from, and reward each lesson once a day per person. To go back:
--
--   ALTER TABLE "activity_logs" DROP COLUMN "rewardedOn";
--   ALTER TABLE "transcripts" DROP CONSTRAINT "uq_transcripts_material_sequence";
--   ALTER TABLE "materials" DROP COLUMN "slug", DROP COLUMN "sources",
--     DROP COLUMN "translationStatus";

ALTER TABLE "materials"
  ADD COLUMN "slug" character varying(120),
  ADD COLUMN "sources" jsonb,
  ADD COLUMN "translationStatus" character varying,
  ADD CONSTRAINT "uq_materials_slug" UNIQUE ("slug");

-- Sentences that share a number are numbered again, in the order they had.
UPDATE "transcripts" sentence SET "sequenceNumber" = numbered."position"
FROM (
  SELECT "id", row_number() OVER (
    PARTITION BY "materialId" ORDER BY "sequenceNumber", "created_at", "id"
  ) AS "position"
  FROM "transcripts"
  WHERE "materialId" IN (
    SELECT "materialId" FROM "transcripts"
    GROUP BY "materialId", "sequenceNumber" HAVING count(*) > 1
  )
) numbered
WHERE numbered."id" = sentence."id";
ALTER TABLE "transcripts" ADD CONSTRAINT "uq_transcripts_material_sequence"
  UNIQUE ("materialId", "sequenceNumber");

ALTER TABLE "activity_logs"
  ADD COLUMN "rewardedOn" date,
  ADD CONSTRAINT "uq_activity_logs_reward"
    UNIQUE ("userId", "materialId", "rewardedOn");
