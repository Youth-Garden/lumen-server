-- Migration 0015: Foreign keys on userId/authorId for clean account deletion (EXP-03-BE)

DO $$
DECLARE
  orphan_count integer;
  tbl text;
  tables text[] := ARRAY[
    'activity_logs',
    'notifications',
    'activities',
    'daily_goal_histories',
    'learning_profiles',
    'vocab_memory_states',
    'vocab_review_logs',
    'vocab_study_settings',
    'vocab_user_progress'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format(
      'SELECT COUNT(*)::int FROM %I t WHERE NOT EXISTS (SELECT 1 FROM "iam_users" u WHERE u."id" = t."userId")',
      tbl
    ) INTO orphan_count;
    RAISE NOTICE 'Orphan rows in %: %', tbl, orphan_count;
  END LOOP;

  SELECT COUNT(*)::int INTO orphan_count
  FROM "vocab_folders" f
  WHERE f."authorId" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "iam_users" u WHERE u."id" = f."authorId");
  RAISE NOTICE 'Orphan authorId rows in vocab_folders: %', orphan_count;
END $$;

ALTER TABLE "activity_logs"
  ADD CONSTRAINT "FK_activity_logs_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "notifications"
  ADD CONSTRAINT "FK_notifications_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "activities"
  ADD CONSTRAINT "FK_activities_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "daily_goal_histories"
  ADD CONSTRAINT "FK_daily_goal_histories_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "learning_profiles"
  ADD CONSTRAINT "FK_learning_profiles_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "vocab_memory_states"
  ADD CONSTRAINT "FK_vocab_memory_states_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "vocab_review_logs"
  ADD CONSTRAINT "FK_vocab_review_logs_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "vocab_study_settings"
  ADD CONSTRAINT "FK_vocab_study_settings_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "vocab_user_progress"
  ADD CONSTRAINT "FK_vocab_user_progress_user"
  FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE CASCADE NOT VALID;

ALTER TABLE "vocab_folders"
  ALTER COLUMN "authorId" DROP NOT NULL,
  ADD CONSTRAINT "FK_vocab_folders_author"
  FOREIGN KEY ("authorId") REFERENCES "iam_users"("id") ON DELETE SET NULL NOT VALID;
