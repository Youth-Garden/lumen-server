-- Migration 0004: A card is due when "nextReviewAt" has passed. Drop the stored
-- copy of that state, which was never updated when time passed.

DROP INDEX "idx_user_progress_missed";
ALTER TABLE "vocab_user_progress" DROP COLUMN "isWilted";
CREATE INDEX "idx_user_progress_missed" ON "vocab_user_progress" ("userId", "masteryScore");
