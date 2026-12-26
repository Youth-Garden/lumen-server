-- Migration 0019: Let a definition have its own pronunciation, for words that
-- sound different in another meaning. NULL means it sounds like the word.

ALTER TABLE "vocab_definitions" ADD COLUMN "pronunciation" jsonb;
