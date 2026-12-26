export interface UserDataTablePolicy {
  entityFile: string;
  column: 'userId' | 'authorId';
  fkRule: 'CASCADE' | 'RESTRICT' | 'SET_NULL';
  exportSection: string;
  reason?: string;
}

/**
 * Single registry of every table column holding a learner's id (AC-453).
 * Adding a new entity with userId or authorId without registering its FK and
 * export decision fails user-data-coverage.spec.ts.
 */
export const USER_DATA_REGISTRY: readonly UserDataTablePolicy[] = [
  {
    entityFile: 'iam/infrastructure/entities/session.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'sessions',
  },
  {
    entityFile: 'iam/infrastructure/entities/user-role.entity.ts',
    column: 'userId',
    fkRule: 'RESTRICT',
    exportSection: 'account.roles',
    reason: 'Protected by last-admin rule before account deletion',
  },
  {
    entityFile: 'material/infrastructure/entities/activity-log.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'dictation',
  },
  {
    entityFile: 'notification/infrastructure/entities/notification.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'notifications',
  },
  {
    entityFile:
      'notification/infrastructure/entities/reminder-settings.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'settings.reminders',
  },
  {
    entityFile:
      'notification/infrastructure/entities/reminder-delivery.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'EXCLUDED',
    reason: 'Delivery history is operational state and erased on deletion',
  },
  {
    entityFile: 'progress/infrastructure/entities/activity.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'progress.activities',
  },
  {
    entityFile: 'progress/infrastructure/entities/daily-goal-history.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'settings.dailyGoalHistory',
  },
  {
    entityFile: 'progress/infrastructure/entities/learning-profile.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'progress',
  },
  {
    entityFile: 'vocabulary/infrastructure/entities/content-report.entity.ts',
    column: 'userId',
    fkRule: 'SET_NULL',
    exportSection: 'reports',
    reason:
      'Reports are kept anonymized (userId and note set to null) on deletion',
  },
  {
    entityFile: 'vocabulary/infrastructure/entities/folder.entity.ts',
    column: 'authorId',
    fkRule: 'SET_NULL',
    exportSection: 'folders',
    reason:
      'Private folders are deleted; system folders keep content with null authorId',
  },
  {
    entityFile: 'vocabulary/infrastructure/entities/memory-state.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'memory',
  },
  {
    entityFile: 'vocabulary/infrastructure/entities/review-log.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'reviews',
  },
  {
    entityFile: 'vocabulary/infrastructure/entities/study-settings.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'settings.study',
  },
  {
    entityFile: 'vocabulary/infrastructure/entities/user-progress.entity.ts',
    column: 'userId',
    fkRule: 'CASCADE',
    exportSection: 'EXCLUDED',
    reason: 'Legacy SRS table superseded by FSRS; erased on deletion',
  },
];
