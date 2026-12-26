-- Migration 0009: Replace iam_users.role with roles made of permissions, and
-- add account locks and the audit log.
--
-- Stop the old version before running it, because that version reads "role".
-- To go back, run this by hand before starting the old version:
--
--   CREATE TYPE "iam_users_role_enum" AS ENUM('USER', 'ADMIN');
--   ALTER TABLE "iam_users" ADD COLUMN "role" "iam_users_role_enum" NOT NULL DEFAULT 'USER';
--   UPDATE "iam_users" SET "role" = 'ADMIN' WHERE "id" IN (
--     SELECT ur."userId" FROM "iam_user_roles" ur
--     JOIN "iam_roles" r ON r."id" = ur."roleId" WHERE r."code" = 'ADMIN'
--   );

CREATE TABLE "iam_roles" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" timestamp,
  "code" varchar(50),
  "name" jsonb NOT NULL,
  "description" jsonb,
  "permissions" text[] NOT NULL DEFAULT '{}',
  "version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "PK_aa79b0099c20eed09191e9d4159" PRIMARY KEY ("id"),
  CONSTRAINT "uq_iam_roles_code" UNIQUE ("code")
);
CREATE UNIQUE INDEX "uq_iam_roles_name_en" ON "iam_roles" (lower("name" ->> 'en'));
CREATE UNIQUE INDEX "uq_iam_roles_name_vi" ON "iam_roles" (lower("name" ->> 'vi'));

CREATE TABLE "iam_user_roles" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" timestamp,
  "userId" uuid NOT NULL,
  "roleId" uuid NOT NULL,
  CONSTRAINT "PK_b28528ba8d47777a60b12a88f1b" PRIMARY KEY ("id"),
  CONSTRAINT "uq_iam_user_roles_user_role" UNIQUE ("userId", "roleId"),
  CONSTRAINT "fk_iam_user_roles_user" FOREIGN KEY ("userId") REFERENCES "iam_users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "fk_iam_user_roles_role" FOREIGN KEY ("roleId") REFERENCES "iam_roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
);
CREATE INDEX "idx_iam_user_roles_role" ON "iam_user_roles" ("roleId");

CREATE TABLE "iam_audit_logs" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "actorType" varchar(20) NOT NULL,
  "actorId" uuid,
  "action" varchar(80) NOT NULL,
  "targetType" varchar(40) NOT NULL,
  "targetId" uuid,
  "targetLabel" varchar(255),
  "before" jsonb,
  "after" jsonb,
  "batchId" uuid,
  CONSTRAINT "PK_f1e77468ceeedc1efc835c0bc8f" PRIMARY KEY ("id")
);
CREATE INDEX "idx_iam_audit_logs_created" ON "iam_audit_logs" ("created_at", "id");
CREATE INDEX "idx_iam_audit_logs_actor" ON "iam_audit_logs" ("actorId");
CREATE INDEX "idx_iam_audit_logs_target" ON "iam_audit_logs" ("targetType", "targetId");

ALTER TABLE "iam_users"
  ADD COLUMN "lockedAt" timestamp,
  ADD COLUMN "lockedReason" varchar(30);

INSERT INTO "iam_roles" ("code", "name", "permissions") VALUES
  ('ADMIN', '{"en": "Admin", "vi": "Quản trị viên"}', '{}'),
  ('CS', '{"en": "Customer support", "vi": "Chăm sóc khách hàng"}', ARRAY[
    'user.read', 'user.read-contact', 'user.read-progress', 'user.update',
    'user.lock', 'user.revoke-sessions'
  ]),
  ('CONTENT', '{"en": "Content", "vi": "Nội dung"}', ARRAY[
    'vocabulary.read', 'vocabulary.create', 'vocabulary.update',
    'vocabulary.review', 'vocabulary.import', 'vocabulary.export',
    'folder.read', 'folder.create', 'folder.update',
    'topic.create', 'topic.update', 'topic.delete',
    'material.read', 'material.update',
    'media.read', 'media.upload', 'media.delete'
  ]),
  ('MARKETING', '{"en": "Marketing", "vi": "Tiếp thị"}', ARRAY[
    'media.read', 'media.upload',
    'banner.read', 'banner.create', 'banner.update', 'banner.delete', 'banner.publish',
    'campaign.read', 'campaign.create', 'campaign.update', 'campaign.delete', 'campaign.publish',
    'notification.read', 'notification.create', 'notification.update', 'notification.delete', 'notification.send',
    'analytics.read'
  ]);

INSERT INTO "iam_user_roles" ("userId", "roleId")
SELECT u."id", r."id"
FROM "iam_users" u
JOIN "iam_roles" r ON r."code" = 'ADMIN'
WHERE u."role" = 'ADMIN';

ALTER TABLE "iam_users" DROP COLUMN "role";
DROP TYPE "iam_users_role_enum";
