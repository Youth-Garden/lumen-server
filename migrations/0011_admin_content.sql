-- Migration 0011: Prepare content for the admin app: versions against lost
-- edits, reasons for rejected translations, items the seed must not bring
-- back, and uploaded files.
--
-- Only adds tables and columns. To go back, run this by hand:
--
--   DROP TABLE "media_assets";
--   DROP TABLE "vocab_seed_exclusions";
--   ALTER TABLE "vocab_examples" DROP COLUMN "reviewReason";
--   ALTER TABLE "vocab_definitions" DROP COLUMN "reviewReason";
--   ALTER TABLE "materials" DROP COLUMN "version";
--   ALTER TABLE "vocab_topics" DROP COLUMN "version";
--   ALTER TABLE "vocab_folders" DROP COLUMN "version";
--   ALTER TABLE "vocab_words" DROP COLUMN "version";

ALTER TABLE "vocab_words" ADD COLUMN "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "vocab_folders" ADD COLUMN "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "vocab_topics" ADD COLUMN "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "materials" ADD COLUMN "version" integer NOT NULL DEFAULT 1;

ALTER TABLE "vocab_definitions" ADD COLUMN "reviewReason" varchar(30);
ALTER TABLE "vocab_examples" ADD COLUMN "reviewReason" varchar(30);

CREATE TABLE "vocab_seed_exclusions" (
  "kind" varchar(10) NOT NULL,
  "key" varchar(255) NOT NULL,
  CONSTRAINT "pk_vocab_seed_exclusions" PRIMARY KEY ("kind", "key")
);

CREATE TABLE "media_assets" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" timestamp,
  "kind" varchar(10) NOT NULL,
  "preset" varchar(20) NOT NULL,
  "url" varchar(500) NOT NULL,
  "storageKey" varchar(255) NOT NULL,
  "fileName" varchar(255) NOT NULL,
  "mimeType" varchar(50) NOT NULL,
  "bytes" integer NOT NULL,
  "width" integer,
  "height" integer,
  "checksum" varchar(64) NOT NULL,
  CONSTRAINT "pk_media_assets" PRIMARY KEY ("id"),
  CONSTRAINT "uq_media_assets_checksum_preset" UNIQUE ("checksum", "preset")
);
