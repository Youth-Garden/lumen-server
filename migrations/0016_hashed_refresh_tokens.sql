-- Migration 0016: Store refresh tokens as hashes and keep one row per sign-in.
--
-- Stop the old version before running it, because that version reads
-- "refreshToken". The tokens cannot be restored from their hashes, so going back
-- signs everyone out. Run this by hand before starting the old version:
--
--   DELETE FROM "iam_sessions";
--   ALTER TABLE "iam_sessions" DROP COLUMN "refreshTokenHash", DROP COLUMN "lastUsedAt",
--     ADD COLUMN "refreshToken" character varying NOT NULL;
--   CREATE INDEX "idx_sessions_refresh_token" ON "iam_sessions" ("refreshToken");
--   ALTER TABLE "iam_sessions" DROP CONSTRAINT "FK_e71f3981ca6dec4e5a5e2124861";
--   ALTER TABLE "iam_sessions" ADD CONSTRAINT "FK_e71f3981ca6dec4e5a5e2124861"
--     FOREIGN KEY ("userId") REFERENCES "iam_users"("id");

-- Two sign-ins of one person within the same second got the same token.
DELETE FROM "iam_sessions" older
USING "iam_sessions" newer
WHERE older."refreshToken" = newer."refreshToken"
  AND (older."created_at", older."id") < (newer."created_at", newer."id");

ALTER TABLE "iam_sessions"
  ADD COLUMN "refreshTokenHash" character varying(64),
  ADD COLUMN "lastUsedAt" timestamptz;
UPDATE "iam_sessions" SET
  "refreshTokenHash" = encode(sha256(convert_to("refreshToken", 'UTF8')), 'hex'),
  "lastUsedAt" = "created_at";
ALTER TABLE "iam_sessions"
  ALTER COLUMN "refreshTokenHash" SET NOT NULL,
  ALTER COLUMN "lastUsedAt" SET NOT NULL,
  ADD CONSTRAINT "uq_sessions_refresh_token_hash" UNIQUE ("refreshTokenHash"),
  DROP COLUMN "refreshToken";

ALTER TABLE "iam_sessions" DROP CONSTRAINT "FK_e71f3981ca6dec4e5a5e2124861";
ALTER TABLE "iam_sessions" ADD CONSTRAINT "FK_e71f3981ca6dec4e5a5e2124861"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE;
