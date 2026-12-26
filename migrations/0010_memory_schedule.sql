-- Migration 0010: Store one memory state per learner and word, a log of every
-- review, daily study limits, and the scheduler settings behind each state.

CREATE TABLE "vocab_scheduler_configs" (
  "id" character varying(30) NOT NULL,
  "libraryVersion" character varying(20) NOT NULL,
  "settings" jsonb NOT NULL,
  CONSTRAINT "PK_d24619f8a2e695613d4e2b9fa47" PRIMARY KEY ("id")
);

INSERT INTO "vocab_scheduler_configs" ("id", "libraryVersion", "settings")
VALUES ('fsrs7-v1', '6.0.1', '{
  "version": "FSRS-7",
  "desiredRetention": 0.9,
  "learningSteps": ["10m"],
  "relearningSteps": ["10m"],
  "enableShortTerm": true,
  "allowModelOverride": false,
  "graduatingInterval": 1,
  "maximumInterval": 365,
  "enableFuzz": true,
  "weights": [
    0.1104, 2.2395, 3.9221, 11.7841, 6.1686, 0.6457, 3.6807, 1.9795, 0,
    1.3826, 0.7024, 0.5999, 0.8146, 0.6398, 1, 1.3207, 0.6707, 3.8668,
    0.4416, 0.0934, 1.8631, 0.6162, 1.0869, 0.1567, 0.0801, 0.2421, 0.9464,
    0.1433, 0.7145, 0, 0.5667, 0.3734, 0.5333, 0.3048
  ]
}');

CREATE TABLE "vocab_memory_states" (
  "userId" uuid NOT NULL,
  "wordId" uuid NOT NULL,
  "stage" character varying(12) NOT NULL,
  "stability" double precision NOT NULL,
  "stabilityFast" double precision NOT NULL,
  "difficulty" double precision NOT NULL,
  "intervalDays" double precision NOT NULL,
  "dueAt" TIMESTAMP WITH TIME ZONE,
  "lastReviewedAt" TIMESTAMP WITH TIME ZONE,
  "learningStep" integer NOT NULL,
  "reps" integer NOT NULL,
  "lapses" integer NOT NULL,
  "level" smallint NOT NULL,
  "resetAt" TIMESTAMP WITH TIME ZONE,
  "origin" character varying(10) NOT NULL,
  "configId" character varying(30) NOT NULL,
  CONSTRAINT "PK_6cc02cc5fc442c149b27c4aa626" PRIMARY KEY ("userId", "wordId"),
  CONSTRAINT "FK_328fd05e42db5728b81f1aeb0f7" FOREIGN KEY ("wordId") REFERENCES "vocab_words"("id") ON DELETE CASCADE,
  CONSTRAINT "FK_bb1d3431aa082737db2ff00953d" FOREIGN KEY ("configId") REFERENCES "vocab_scheduler_configs"("id")
);
CREATE INDEX "idx_memory_states_user_due" ON "vocab_memory_states" ("userId", "dueAt");

CREATE TABLE "vocab_review_logs" (
  "userId" uuid NOT NULL,
  "id" uuid NOT NULL,
  "wordId" uuid NOT NULL,
  "kind" character varying(12) NOT NULL,
  "evidence" jsonb NOT NULL,
  "rating" smallint NOT NULL,
  "reviewedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "localDate" date NOT NULL,
  "timeZone" character varying(64) NOT NULL,
  "stateBefore" jsonb,
  "stateAfter" jsonb NOT NULL,
  "status" character varying(10) NOT NULL,
  "configId" character varying(30) NOT NULL,
  CONSTRAINT "PK_e17d69953ca9807045295ffd14b" PRIMARY KEY ("userId", "id"),
  CONSTRAINT "FK_b22c4ea09e52ab486d4bfbe9e9e" FOREIGN KEY ("wordId") REFERENCES "vocab_words"("id") ON DELETE CASCADE
);
CREATE INDEX "idx_review_logs_user_word_time" ON "vocab_review_logs" ("userId", "wordId", "reviewedAt");
CREATE INDEX "idx_review_logs_user_date" ON "vocab_review_logs" ("userId", "localDate");

CREATE TABLE "vocab_study_settings" (
  "userId" uuid NOT NULL,
  "newPerDay" integer NOT NULL,
  "reviewsPerDay" integer NOT NULL,
  CONSTRAINT "PK_d59fdcae6dca71bc39a17b390cc" PRIMARY KEY ("userId")
);

CREATE TABLE "vocab_memory_conversions" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "convertedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "configId" character varying(30) NOT NULL,
  "counts" jsonb NOT NULL,
  CONSTRAINT "PK_8853c8812a48047c00494362482" PRIMARY KEY ("id")
);
