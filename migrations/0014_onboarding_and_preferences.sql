-- Migration 0014: Onboarding preferences, account language, and 10-minute default daily goal (EXP-01).
--
-- Adds columns and backfills onboardedAt for existing active learners. To go back, run this by hand:
--
--   ALTER TABLE "learning_profiles" ALTER COLUMN "dailyGoalMinutes" SET DEFAULT 15;
--   ALTER TABLE "vocab_study_settings" DROP CONSTRAINT "fk_study_settings_current_folder";
--   ALTER TABLE "vocab_study_settings" DROP COLUMN "onboardedAt";
--   ALTER TABLE "vocab_study_settings" DROP COLUMN "currentFolderId";
--   ALTER TABLE "vocab_study_settings" DROP COLUMN "level";
--   ALTER TABLE "iam_users" DROP COLUMN "language";

ALTER TABLE "iam_users" ADD COLUMN "language" varchar(2) NOT NULL DEFAULT 'vi';

ALTER TABLE "vocab_study_settings" ADD COLUMN "level" varchar(2);
ALTER TABLE "vocab_study_settings" ADD COLUMN "currentFolderId" uuid;
ALTER TABLE "vocab_study_settings" ADD COLUMN "onboardedAt" timestamptz;

ALTER TABLE "vocab_study_settings"
  ADD CONSTRAINT "fk_study_settings_current_folder"
  FOREIGN KEY ("currentFolderId") REFERENCES "vocab_folders"("id") ON DELETE SET NULL;

INSERT INTO "vocab_study_settings" ("userId", "newPerDay", "reviewsPerDay", "onboardedAt")
SELECT DISTINCT "userId", 10, 100, now()
FROM "activities"
ON CONFLICT ("userId") DO UPDATE
  SET "onboardedAt" = COALESCE("vocab_study_settings"."onboardedAt", EXCLUDED."onboardedAt");

ALTER TABLE "learning_profiles" ALTER COLUMN "dailyGoalMinutes" SET DEFAULT 10;
