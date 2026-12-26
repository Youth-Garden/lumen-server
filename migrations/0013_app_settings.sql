-- Migration 0013: System settings (ADM-BE-09)

CREATE TABLE "app_settings" (
  "key" character varying(50) NOT NULL,
  "value" jsonb NOT NULL,
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_by" uuid,
  CONSTRAINT "PK_app_settings_key" PRIMARY KEY ("key")
);
