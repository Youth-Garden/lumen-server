-- Migration 0008: Keep the topic of a card only in "vocab_topics". Cards that
-- have just a copied topic name are linked to the topic with that name in their
-- folder, which is created when missing. Then the copies are dropped.

CREATE TEMP TABLE card_topic_copies ON COMMIT DROP AS
SELECT
  copy.*,
  COALESCE(NULLIF(copy.name->>'en', ''), NULLIF(copy.name->>'vi', '')) AS label
FROM (
  SELECT
    card.id AS card_id,
    card."folderId" AS folder_id,
    CASE jsonb_typeof(source.topic)
      WHEN 'object' THEN source.topic
      WHEN 'string' THEN jsonb_build_object('en', source.topic #>> '{}')
    END AS name,
    source.image_url
  FROM "vocab_flashcards" AS card
  JOIN "vocab_folders" AS folder ON folder.id = card."folderId"
  JOIN "vocab_words" AS word ON word.id = card."wordId"
  -- A private folder never listed the topic of the shared word as its own.
  CROSS JOIN LATERAL (
    SELECT
      CASE WHEN is_shared THEN COALESCE(NULLIF(card.topic, 'null'), word.topic) ELSE card.topic END AS topic,
      CASE WHEN is_shared THEN COALESCE(card."topicImageUrl", word."topicImageUrl") ELSE card."topicImageUrl" END AS image_url
    FROM (SELECT folder."isSystem" OR folder.category IS NOT NULL AS is_shared) AS folder_kind
  ) AS source
  WHERE card."topicId" IS NULL
) AS copy;

INSERT INTO "vocab_topics" ("folderId", "name", "imageUrl", "orderIndex")
SELECT
  missing.folder_id,
  missing.name,
  missing.image_url,
  COALESCE((SELECT MAX(topic."orderIndex") FROM "vocab_topics" AS topic WHERE topic."folderId" = missing.folder_id), -1)
    + ROW_NUMBER() OVER (PARTITION BY missing.folder_id ORDER BY missing.label)
FROM (
  SELECT
    folder_id,
    label,
    (ARRAY_AGG(name ORDER BY (name ? 'vi') DESC, card_id))[1] AS name,
    MAX(image_url) AS image_url
  FROM card_topic_copies
  WHERE label IS NOT NULL
  GROUP BY folder_id, label
) AS missing
WHERE NOT EXISTS (
  SELECT 1 FROM "vocab_topics" AS topic
  WHERE topic."folderId" = missing.folder_id
    AND missing.label IN (topic.name->>'en', topic.name->>'vi')
);

UPDATE "vocab_flashcards" AS card
SET "topicId" = (
  SELECT topic.id FROM "vocab_topics" AS topic
  WHERE topic."folderId" = copy.folder_id
    AND copy.label IN (topic.name->>'en', topic.name->>'vi')
  ORDER BY topic."orderIndex", topic.created_at, topic.id
  LIMIT 1
)
FROM card_topic_copies AS copy
WHERE copy.card_id = card.id AND copy.label IS NOT NULL;

UPDATE "vocab_topics" AS topic
SET "imageUrl" = copy.image_url
FROM (
  SELECT "topicId", MAX("topicImageUrl") AS image_url
  FROM "vocab_flashcards"
  WHERE "topicImageUrl" IS NOT NULL
  GROUP BY "topicId"
) AS copy
WHERE copy."topicId" = topic.id AND topic."imageUrl" IS NULL;

ALTER TABLE "vocab_flashcards" DROP COLUMN "topic", DROP COLUMN "topicImageUrl";
ALTER TABLE "vocab_words" DROP COLUMN "topic", DROP COLUMN "topicImageUrl";
