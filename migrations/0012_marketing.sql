-- Migration 0012: Marketing campaigns, banners, banner stats, broadcasts, and notification path/broadcastId (ADM-BE-08)

CREATE TABLE "marketing_campaigns" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "name" character varying(100) NOT NULL,
  "note" character varying(500),
  "audience" character varying(20) NOT NULL,
  "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "status" character varying(20) NOT NULL DEFAULT 'DRAFT',
  "version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "PK_marketing_campaigns" PRIMARY KEY ("id")
);

CREATE TABLE "marketing_banners" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "campaignId" uuid,
  "title" jsonb NOT NULL,
  "body" jsonb NOT NULL,
  "ctaLabel" jsonb NOT NULL,
  "ctaPath" character varying(255) NOT NULL,
  "imageUrl" character varying(1024),
  "audience" character varying(20) NOT NULL,
  "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "priority" integer NOT NULL DEFAULT 50,
  "status" character varying(20) NOT NULL DEFAULT 'DRAFT',
  "version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "PK_marketing_banners" PRIMARY KEY ("id"),
  CONSTRAINT "FK_marketing_banners_campaign" FOREIGN KEY ("campaignId") REFERENCES "marketing_campaigns"("id") ON DELETE RESTRICT
);

CREATE TABLE "marketing_banner_stats" (
  "bannerId" uuid NOT NULL,
  "day" date NOT NULL,
  "views" integer NOT NULL DEFAULT 0,
  "clicks" integer NOT NULL DEFAULT 0,
  CONSTRAINT "PK_marketing_banner_stats" PRIMARY KEY ("bannerId", "day"),
  CONSTRAINT "FK_marketing_banner_stats_banner" FOREIGN KEY ("bannerId") REFERENCES "marketing_banners"("id") ON DELETE CASCADE
);

CREATE TABLE "marketing_broadcasts" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" TIMESTAMP,
  "campaignId" uuid,
  "title" jsonb NOT NULL,
  "body" jsonb NOT NULL,
  "path" character varying(255),
  "audience" character varying(20) NOT NULL,
  "scheduledAt" TIMESTAMP WITH TIME ZONE,
  "sentAt" TIMESTAMP WITH TIME ZONE,
  "sendingStartedAt" TIMESTAMP WITH TIME ZONE,
  "recipientCount" integer,
  "status" character varying(20) NOT NULL DEFAULT 'DRAFT',
  "version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "PK_marketing_broadcasts" PRIMARY KEY ("id"),
  CONSTRAINT "FK_marketing_broadcasts_campaign" FOREIGN KEY ("campaignId") REFERENCES "marketing_campaigns"("id") ON DELETE RESTRICT
);

ALTER TABLE "notifications"
  ADD COLUMN IF NOT EXISTS "broadcastId" uuid,
  ADD COLUMN IF NOT EXISTS "path" character varying(255);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_notifications_broadcast_user"
  ON "notifications" ("broadcastId", "userId")
  WHERE "broadcastId" IS NOT NULL;
