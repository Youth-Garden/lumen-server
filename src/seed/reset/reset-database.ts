import type { EntityManager } from 'typeorm';

const RESET_TABLES = [
  'activities',
  'activity_logs',
  'daily_goal_histories',
  'learning_profiles',
  'notifications',
  'vocab_review_logs',
  'vocab_memory_states',
  'vocab_memory_conversions',
  'vocab_study_settings',
  'vocab_user_progress',
  'vocab_flashcards',
  'vocab_word_relations',
  'vocab_examples',
  'vocab_definitions',
  'vocab_topics',
  'vocab_words',
  'vocab_folders',
  'vocab_seed_versions',
  'vocab_seed_exclusions',
  'transcripts',
  'materials',
  'media_assets',
  'badges',
  'content_reports',
  'reminder_deliveries',
  'reminder_settings',
  'marketing_banner_stats',
  'marketing_broadcasts',
  'marketing_banners',
  'marketing_campaigns',
  'app_settings',
  'iam_audit_logs',
  'iam_user_roles',
  'iam_sessions',
  'iam_users',
];

export async function resetDatabase(manager: EntityManager): Promise<void> {
  await manager.query(
    `TRUNCATE TABLE ${RESET_TABLES.map((table) => `"${table}"`).join(', ')}`,
  );
  console.log(`Emptied ${RESET_TABLES.length} tables.`);
}
