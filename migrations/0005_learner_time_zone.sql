-- Migration 0005: Give every account a time zone and store the learner's day of
-- each activity, so that days no longer depend on the time zone of the server.
--
-- Stop the old version before running it, because that version does not fill
-- "localDate". To go back, run this by hand before starting the old version:
--
--   ALTER TABLE "learning_profiles" ALTER COLUMN "lastActivityDate" TYPE timestamp;
--   DROP INDEX "idx_activities_user_local_date";
--   ALTER TABLE "activities" DROP COLUMN "localDate";
--   ALTER TABLE "iam_users" DROP COLUMN "timeZone", DROP COLUMN "timeZoneMode";

ALTER TABLE "iam_users"
  ADD COLUMN "timeZone" character varying(64) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  ADD COLUMN "timeZoneMode" character varying(6) NOT NULL DEFAULT 'AUTO';

-- "timestamp" holds the time of the server, so its date is the day shown so far.
ALTER TABLE "activities" ADD COLUMN "localDate" date;
UPDATE "activities" SET "localDate" = "timestamp"::date;
ALTER TABLE "activities" ALTER COLUMN "localDate" SET NOT NULL;
CREATE INDEX "idx_activities_user_local_date" ON "activities" ("userId", "localDate");

ALTER TABLE "learning_profiles" ALTER COLUMN "lastActivityDate" TYPE date;
