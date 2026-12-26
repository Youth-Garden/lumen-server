-- Migration 0017: Reminder settings and delivery records (EXP-02).
--
-- To go back, run this by hand:
--   ALTER TABLE "notifications" DROP COLUMN "kind";
--   ALTER TABLE "notifications" DROP COLUMN "path";
--   DROP TABLE "reminder_deliveries";
--   DROP TABLE "reminder_settings";

CREATE TABLE "reminder_settings" (
  "userId" uuid PRIMARY KEY REFERENCES "iam_users"("id") ON DELETE CASCADE,
  "inAppEnabled" boolean NOT NULL DEFAULT false,
  "emailEnabled" boolean NOT NULL DEFAULT false,
  "localTime" varchar(5) NOT NULL DEFAULT '20:00',
  "weekdays" smallint[] NOT NULL DEFAULT '{}',
  "unsubscribeTokenHash" varchar(64),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "reminder_deliveries" (
  "id" uuid PRIMARY KEY,
  "userId" uuid NOT NULL REFERENCES "iam_users"("id") ON DELETE CASCADE,
  "channel" varchar(10) NOT NULL,
  "localDate" date NOT NULL,
  "status" varchar(10) NOT NULL,
  "attemptCount" smallint NOT NULL DEFAULT 0,
  "lastAttemptAt" timestamptz,
  "sentAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "uq_reminder_delivery_day"
    UNIQUE ("userId", "channel", "localDate"),
  CONSTRAINT "chk_reminder_delivery_channel"
    CHECK ("channel" IN ('in_app', 'email')),
  CONSTRAINT "chk_reminder_delivery_status"
    CHECK ("status" IN ('pending', 'sent', 'failed'))
);

CREATE INDEX "idx_reminder_deliveries_retry"
  ON "reminder_deliveries" ("status", "lastAttemptAt");

ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "path" varchar(255);
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "kind" varchar(20);
