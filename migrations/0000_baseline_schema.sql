-- Migration 0000: Baseline schema
-- Creates every table, index and extension the entities need on an empty database.
-- Databases created before this file exists must be marked with:
--   pnpm db:migrate --baseline

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE "iam_users_authprovider_enum" AS ENUM('GOOGLE', 'EMAIL');
CREATE TYPE "iam_users_role_enum" AS ENUM('USER', 'ADMIN');

CREATE TABLE "iam_users" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "email" character varying NOT NULL,
  "authProvider" "iam_users_authprovider_enum" NOT NULL DEFAULT 'EMAIL',
  "providerId" character varying,
  "fullName" character varying,
  "avatarUrl" character varying,
  "phone" character varying,
  "role" "iam_users_role_enum" NOT NULL DEFAULT 'USER',
  "planId" uuid,
  CONSTRAINT "UQ_0692f810e8926469bec26da0d99" UNIQUE ("email"),
  CONSTRAINT "PK_02086c69f80fed8ae319ec498ec" PRIMARY KEY ("id")
);

CREATE TABLE "iam_sessions" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "userId" uuid NOT NULL,
  "refreshToken" character varying NOT NULL,
  "userAgent" character varying,
  "ipAddress" character varying,
  "expiresAt" TIMESTAMP NOT NULL,
  CONSTRAINT "PK_36956c112e7109dc03df5cba147" PRIMARY KEY ("id")
);
CREATE INDEX "idx_sessions_user_id" ON "iam_sessions" ("userId");
CREATE INDEX "idx_sessions_refresh_token" ON "iam_sessions" ("refreshToken");

CREATE TABLE "transcripts" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "materialId" uuid NOT NULL,
  "sequenceNumber" integer NOT NULL,
  "text" jsonb NOT NULL DEFAULT '{}',
  "startTime" double precision,
  "endTime" double precision,
  CONSTRAINT "PK_40c75f89c1fc953cd33e702247d" PRIMARY KEY ("id")
);
CREATE TYPE "materials_type_enum" AS ENUM('AUDIO', 'VIDEO', 'TEXT');
CREATE TYPE "materials_level_enum" AS ENUM('A1', 'A2', 'B1', 'B2', 'C1', 'C2');

CREATE TABLE "materials" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "title" jsonb NOT NULL DEFAULT '{}',
  "description" jsonb,
  "type" "materials_type_enum" NOT NULL,
  "mediaUrl" character varying(1024),
  "thumbnailUrl" character varying(1024),
  "level" "materials_level_enum",
  "tags" jsonb,
  "duration" integer,
  "viewCount" integer NOT NULL DEFAULT '0',
  CONSTRAINT "PK_2fd1a93ecb222a28bef28663fa0" PRIMARY KEY ("id")
);
COMMENT ON COLUMN "materials"."duration" IS 'Duration in seconds';
CREATE TYPE "activity_logs_activitytype_enum" AS ENUM('DICTATION', 'READING');

CREATE TABLE "activity_logs" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "userId" uuid NOT NULL,
  "materialId" uuid NOT NULL,
  "activityType" "activity_logs_activitytype_enum" NOT NULL,
  "score" double precision,
  "completedAt" TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT "PK_f25287b6140c5ba18d38776a796" PRIMARY KEY ("id")
);
COMMENT ON COLUMN "activity_logs"."score" IS 'Score or accuracy percentage';

CREATE TABLE "notifications" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "userId" uuid NOT NULL,
  "title" jsonb NOT NULL DEFAULT '{}',
  "description" jsonb NOT NULL DEFAULT '{}',
  "isRead" boolean NOT NULL DEFAULT false,
  CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id")
);
CREATE INDEX "idx_notifications_user_created" ON "notifications" ("userId", "created_at");

CREATE TABLE "activities" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "userId" uuid NOT NULL,
  "type" character varying NOT NULL,
  "title" character varying NOT NULL,
  "description" text NOT NULL,
  "xpEarned" integer NOT NULL,
  "durationMinutes" integer NOT NULL DEFAULT '0',
  "timestamp" TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT "PK_7f4004429f731ffb9c88eb486a8" PRIMARY KEY ("id")
);
CREATE INDEX "idx_activities_user_timestamp" ON "activities" ("userId", "timestamp");

CREATE TABLE "daily_goal_histories" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "userId" uuid NOT NULL,
  "targetMinutes" integer NOT NULL,
  "effectiveFrom" TIMESTAMP NOT NULL,
  "effectiveTo" TIMESTAMP,
  CONSTRAINT "PK_b778f640df450dc2d83d76742ed" PRIMARY KEY ("id")
);
CREATE INDEX "idx_daily_goal_histories_user_effective" ON "daily_goal_histories" ("userId", "effectiveFrom");

CREATE TABLE "badges" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "code" character varying(50) NOT NULL,
  "name" jsonb NOT NULL DEFAULT '{}',
  "description" jsonb NOT NULL DEFAULT '{}',
  "icon" character varying(50) NOT NULL,
  CONSTRAINT "PK_1dfe2861e2269abba032c2abc67" PRIMARY KEY ("id", "code")
);

CREATE TABLE "vocab_examples" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "definitionId" uuid NOT NULL,
  "sentence" jsonb NOT NULL DEFAULT '{}',
  CONSTRAINT "PK_eb6e695f4c76e9f86bcd138a74d" PRIMARY KEY ("id")
);
CREATE INDEX "idx_example_sentence_jsonb" ON "vocab_examples" ("sentence");

CREATE TABLE "vocab_topics" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "folderId" uuid NOT NULL,
  "name" jsonb NOT NULL DEFAULT '{}',
  "imageUrl" character varying,
  "orderIndex" integer NOT NULL DEFAULT '0',
  CONSTRAINT "PK_c1febdfdca89bafe1e98a8db36b" PRIMARY KEY ("id")
);
CREATE INDEX "idx_topics_folder_id" ON "vocab_topics" ("folderId");

CREATE TABLE "vocab_folders" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "name" jsonb NOT NULL DEFAULT '{}',
  "description" jsonb,
  "authorId" uuid NOT NULL,
  "category" jsonb,
  "isSystem" boolean NOT NULL DEFAULT false,
  "imageUrl" text,
  CONSTRAINT "PK_83d5debfd1247bd2ecc08264da5" PRIMARY KEY ("id")
);
CREATE INDEX "idx_folders_author_id" ON "vocab_folders" ("authorId");

CREATE TABLE "vocab_user_progress" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "userId" uuid NOT NULL,
  "flashcardId" uuid NOT NULL,
  "masteryScore" double precision NOT NULL DEFAULT '0',
  "level" integer NOT NULL DEFAULT '0',
  "isWilted" boolean NOT NULL DEFAULT false,
  "learningStep" integer NOT NULL DEFAULT '0',
  "reviewCountAtCurrentLevel" integer NOT NULL DEFAULT '0',
  "intervalDays" double precision NOT NULL DEFAULT '0',
  "nextReviewAt" TIMESTAMP,
  "lastReviewedAt" TIMESTAMP,
  CONSTRAINT "PK_e33c09f0743100fba2d9714ba3d" PRIMARY KEY ("id")
);
CREATE INDEX "idx_user_progress_missed" ON "vocab_user_progress" ("userId", "isWilted", "masteryScore");
CREATE UNIQUE INDEX "idx_user_progress_user_flashcard" ON "vocab_user_progress" ("userId", "flashcardId");
CREATE INDEX "idx_user_progress_due" ON "vocab_user_progress" ("userId", "nextReviewAt");

CREATE TABLE "vocab_flashcards" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "folderId" uuid NOT NULL,
  "wordId" uuid NOT NULL,
  "topicId" uuid,
  "topic" jsonb,
  "topicImageUrl" character varying,
  CONSTRAINT "PK_dee569541b968d335746a70c57f" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "idx_flashcards_folder_word" ON "vocab_flashcards" ("folderId", "wordId");
CREATE INDEX "idx_flashcards_topic_id" ON "vocab_flashcards" ("topicId");
CREATE INDEX "idx_flashcards_word_id" ON "vocab_flashcards" ("wordId");
CREATE INDEX "idx_flashcards_folder_id" ON "vocab_flashcards" ("folderId");
CREATE TYPE "word_relation_type_enum" AS ENUM('SYNONYM', 'ANTONYM', 'RELATED');

CREATE TABLE "vocab_word_relations" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "sourceWordId" uuid NOT NULL,
  "definitionId" uuid,
  "targetWordId" uuid,
  "targetTerm" character varying(255) NOT NULL,
  "relationType" "word_relation_type_enum" NOT NULL,
  "displayOrder" integer NOT NULL DEFAULT '0',
  CONSTRAINT "PK_f8cbb2938ab8a4f5bd19926e474" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "uq_word_relation_word" ON "vocab_word_relations" ("sourceWordId", "targetTerm", "relationType") WHERE "definitionId" IS NULL;
CREATE UNIQUE INDEX "uq_word_relation_sense" ON "vocab_word_relations" ("sourceWordId", "definitionId", "targetTerm", "relationType") WHERE "definitionId" IS NOT NULL;
CREATE INDEX "idx_word_relation_target_term" ON "vocab_word_relations" ("targetTerm");
CREATE INDEX "idx_word_relation_target_word" ON "vocab_word_relations" ("targetWordId");
CREATE INDEX "idx_word_relation_definition" ON "vocab_word_relations" ("definitionId");
CREATE INDEX "idx_word_relation_source" ON "vocab_word_relations" ("sourceWordId");

CREATE TABLE "vocab_words" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "term" character varying NOT NULL,
  "topic" jsonb,
  "topicImageUrl" character varying,
  "phonetic" character varying,
  "phoneticUs" character varying,
  "phoneticUk" character varying,
  "audioUrl" character varying,
  "audioUsUrl" character varying,
  "audioUkUrl" character varying,
  "cefrLevel" character varying,
  "imageUrl" character varying,
  CONSTRAINT "UQ_6afd00ffd8f1de4b573e5b9046e" UNIQUE ("term"),
  CONSTRAINT "PK_fb88de63f17dedf4657e20a054e" PRIMARY KEY ("id")
);
CREATE INDEX "idx_words_cefr" ON "vocab_words" ("cefrLevel");

CREATE TABLE "vocab_definitions" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "wordId" uuid NOT NULL,
  "partOfSpeech" character varying NOT NULL,
  "definition" jsonb NOT NULL DEFAULT '{}',
  CONSTRAINT "PK_a3abe2ab02636c3bb21a2ca473d" PRIMARY KEY ("id")
);
CREATE INDEX "idx_definition_jsonb" ON "vocab_definitions" ("definition");

CREATE TABLE "vocab_seed_versions" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "version" character varying(100) NOT NULL,
  "name" character varying(255) NOT NULL,
  "folderCount" integer NOT NULL DEFAULT '0',
  "wordCount" integer NOT NULL DEFAULT '0',
  "flashcardCount" integer NOT NULL DEFAULT '0',
  "status" character varying(50) NOT NULL DEFAULT 'COMPLETED',
  "metadata" jsonb,
  CONSTRAINT "PK_afcf7318543660dbfb779a646f2" PRIMARY KEY ("id")
);
CREATE INDEX "idx_seed_versions_version" ON "vocab_seed_versions" ("version");

CREATE TABLE "learning_profiles" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "userId" uuid NOT NULL,
  "streak" integer NOT NULL DEFAULT '0',
  "lastActivityDate" TIMESTAMP,
  "totalPoints" integer NOT NULL DEFAULT '0',
  "dailyGoalMinutes" integer NOT NULL DEFAULT '15',
  "unlockedBadges" text,
  "streakFreezes" integer NOT NULL DEFAULT '0',
  "frozenDates" text,
  CONSTRAINT "UQ_7ab2aeef6d95eefcc7d7f0332a5" UNIQUE ("userId"),
  CONSTRAINT "PK_c8fe217cb93e7afbd12e6fb364d" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "idx_learning_profiles_user_id" ON "learning_profiles" ("userId");
CREATE INDEX "idx_learning_profiles_leaderboard" ON "learning_profiles" ("totalPoints", "streak");

-- Foreign keys
ALTER TABLE "iam_sessions" ADD CONSTRAINT "FK_e71f3981ca6dec4e5a5e2124861" FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "transcripts" ADD CONSTRAINT "FK_6274cc3dd5541aa17a595506fee" FOREIGN KEY ("materialId") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "vocab_examples" ADD CONSTRAINT "FK_deb35daa5ae48597358d1eb74e6" FOREIGN KEY ("definitionId") REFERENCES "vocab_definitions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "vocab_topics" ADD CONSTRAINT "FK_3b1fb6743ff4c9b445903c5dd4a" FOREIGN KEY ("folderId") REFERENCES "vocab_folders"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "vocab_user_progress" ADD CONSTRAINT "FK_417b99a1a28c99df0df46d91f91" FOREIGN KEY ("flashcardId") REFERENCES "vocab_flashcards"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "vocab_flashcards" ADD CONSTRAINT "FK_462a8c7fa2ba78456e61f0f0a62" FOREIGN KEY ("topicId") REFERENCES "vocab_topics"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "vocab_flashcards" ADD CONSTRAINT "FK_5d123929907ba4af15016bf2d4b" FOREIGN KEY ("folderId") REFERENCES "vocab_folders"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "vocab_flashcards" ADD CONSTRAINT "FK_bfe93a9fee63f3d23fed8c7c26e" FOREIGN KEY ("wordId") REFERENCES "vocab_words"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "vocab_word_relations" ADD CONSTRAINT "FK_95a5c66d253c0f1c860a7481569" FOREIGN KEY ("sourceWordId") REFERENCES "vocab_words"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "vocab_word_relations" ADD CONSTRAINT "FK_980bb0fe479c229c2c427bb32ac" FOREIGN KEY ("definitionId") REFERENCES "vocab_definitions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "vocab_word_relations" ADD CONSTRAINT "FK_aa5ed4f720789f5ba0f0ee5696d" FOREIGN KEY ("targetWordId") REFERENCES "vocab_words"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "vocab_definitions" ADD CONSTRAINT "FK_ca68550f8a6aa787fefb6b3864b" FOREIGN KEY ("wordId") REFERENCES "vocab_words"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
