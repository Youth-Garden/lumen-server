-- Migration 0018: Learner reports of errors in vocabulary words (EXP-07).
--
-- Only adds a table and indexes. To go back, run this by hand:
--
--   DROP TABLE "content_reports";

CREATE TABLE "content_reports" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" timestamp,
  "userId" uuid,
  "wordId" uuid NOT NULL,
  "reason" varchar(20) NOT NULL,
  "note" varchar(500),
  "status" varchar(15) NOT NULL DEFAULT 'OPEN',
  "closedAt" timestamptz,
  "closedBy" uuid,
  CONSTRAINT "pk_content_reports" PRIMARY KEY ("id"),
  CONSTRAINT "fk_content_reports_user" FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_content_reports_word" FOREIGN KEY ("wordId") REFERENCES "vocab_words"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX "uq_content_reports_open_user_word_reason"
  ON "content_reports" ("userId", "wordId", "reason")
  WHERE "status" = 'OPEN' AND "userId" IS NOT NULL;

CREATE INDEX "idx_content_reports_status_word"
  ON "content_reports" ("status", "wordId");

CREATE INDEX "idx_content_reports_user_created"
  ON "content_reports" ("userId", "created_at");
