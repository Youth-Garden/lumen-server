-- Migration 0020: Record which stored picture belongs to an account. NULL means
-- that Lumen stores no picture for it. To go back:
--
--   ALTER TABLE "iam_users" DROP COLUMN "avatarStorageKey";

ALTER TABLE "iam_users" ADD COLUMN "avatarStorageKey" character varying(255);

-- People can type any address, so only a file named after their own Google id
-- is theirs.
UPDATE "iam_users" account SET "avatarStorageKey" = file."key"
FROM (
  SELECT "id", substring("avatarUrl" from 'avatars/google_[^/?#]+') AS "key"
  FROM "iam_users"
) file
WHERE file."id" = account."id"
  AND account."providerId" <> ''
  AND length(file."key") <= 255
  AND starts_with(file."key", 'avatars/google_' || account."providerId" || '_');
