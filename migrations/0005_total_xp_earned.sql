-- Migration 0005: Keep the XP a user has ever earned apart from the XP left to
-- spend, and index the columns used by the leaderboard.

ALTER TABLE "learning_profiles" ADD COLUMN "totalXpEarned" integer NOT NULL DEFAULT 0;

UPDATE "learning_profiles" AS profile
SET "totalXpEarned" = GREATEST(
  profile."totalPoints",
  COALESCE(
    (
      SELECT SUM(activity."xpEarned")
      FROM "activities" AS activity
      WHERE activity."userId" = profile."userId"
    ),
    0
  )
);

DROP INDEX "idx_learning_profiles_leaderboard";
CREATE INDEX "idx_learning_profiles_xp_earned" ON "learning_profiles" ("totalXpEarned");
CREATE INDEX "idx_activities_timestamp" ON "activities" ("timestamp");
