import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CqrsModule } from '@nestjs/cqrs';
import { WordEntity } from './infrastructure/entities/word.entity';
import { DefinitionEntity } from './infrastructure/entities/definition.entity';
import { ExampleEntity } from './infrastructure/entities/example.entity';
import { FolderEntity } from './infrastructure/entities/folder.entity';
import { FlashcardEntity } from './infrastructure/entities/flashcard.entity';
import { UserProgressEntity } from './infrastructure/entities/user-progress.entity';
import { SeedVersionEntity } from './infrastructure/entities/seed-version.entity';
import { TopicEntity } from './infrastructure/entities/topic.entity';
import { VocabularyController } from './presentation/http/vocabulary.controller';
import { CreateFolderHandler } from './application/commands/create-folder.handler';
import { CreateFlashcardHandler } from './application/commands/create-flashcard.handler';
import { GetVocabularyWordByIdHandler } from './application/queries/get-vocabulary-word-by-id.handler';
import { ListWordsHandler } from './application/queries/list-words.handler';
import { ListFoldersHandler } from './application/queries/list-folders.handler';
import { GetFolderByIdHandler } from './application/queries/get-folder-by-id.handler';
import { GetVocabularyOverviewHandler } from './application/queries/get-vocabulary-overview.handler';
import { ADMIN_FOLDER_COMMAND_HANDLERS } from './application/commands/admin-folder.commands';
import { ADMIN_WORD_IMPORT_HANDLERS } from './application/commands/admin-word-import.handlers';
import { BulkDeleteWordsHandler } from './application/commands/bulk-delete-words.handler';
import { CONTENT_REPORT_HANDLERS } from './application/commands/content-report.handlers';
import { STUDY_PREFERENCES_HANDLERS } from './application/commands/study-preferences.handlers';
import { CreateWordHandler } from './application/commands/create-word.handler';
import { SetWordLevelHandler } from './application/commands/set-word-level.handler';
import { SubmitReviewsHandler } from './application/commands/submit-reviews.handler';
import { UpdateWordHandler } from './application/commands/update-word.handler';
import { ADMIN_FOLDER_QUERY_HANDLERS } from './application/queries/admin-folder.queries';
import { GetAdminWordHandler } from './application/queries/get-admin-word.handler';
import { GetBulkWordImpactHandler } from './application/queries/get-bulk-word-impact.handler';
import { GetContentSummaryHandler } from './application/queries/get-content-summary.handler';
import { GetWordImpactHandler } from './application/queries/get-word-impact.handler';
import { ListAdminReviewsHandler } from './application/queries/list-admin-reviews.handler';
import { ListAdminWordsHandler } from './application/queries/list-admin-words.handler';
import { ADMIN_FOLDER_REPOSITORY } from './application/ports/admin-folder.repository';
import { ADMIN_REVIEW_REPOSITORY } from './application/ports/admin-review.repository';
import { ADMIN_WORD_IMPORT_REPOSITORY } from './application/ports/admin-word-import.repository';
import { ADMIN_WORD_REPOSITORY } from './application/ports/admin-word.repository';
import { CONTENT_REPORT_REPOSITORY } from './application/ports/content-report.repository';
import { AdminFolderRepository } from './infrastructure/repositories/admin-folder.repository';
import { AdminReviewRepository } from './infrastructure/repositories/admin-review.repository';
import { AdminWordImportRepository } from './infrastructure/repositories/admin-word-import.repository';
import { AdminWordRepository } from './infrastructure/repositories/admin-word.repository';
import { ContentReportRepository } from './infrastructure/repositories/content-report.repository';
import { AdminFolderController } from './presentation/http/admin-folder.controller';
import { AdminImportController } from './presentation/http/admin-import.controller';
import { AdminReportController } from './presentation/http/admin-report.controller';
import { AdminReviewController } from './presentation/http/admin-review.controller';
import { AdminWordController } from './presentation/http/admin-word.controller';
import { ContentReportController } from './presentation/http/content-report.controller';
import { ContentReportEntity } from './infrastructure/entities/content-report.entity';
import { SeedExclusionEntity } from './infrastructure/entities/seed-exclusion.entity';
import { UpdateFolderHandler } from './application/commands/update-folder.handler';
import { DeleteFolderHandler } from './application/commands/delete-folder.handler';
import { DeleteFlashcardHandler } from './application/commands/delete-flashcard.handler';
import { ListFolderTopicsHandler } from './application/queries/list-folder-topics.handler';
import { ListAllTopicsHandler } from './application/queries/list-all-topics.handler';
import { ListFolderFlashcardsHandler } from './application/queries/list-folder-flashcards.handler';
import { VOCABULARY_WORD_REPOSITORY } from './domain/repositories/vocabulary-word.repository.interface';
import { FOLDER_REPOSITORY } from './domain/repositories/folder.repository.interface';
import { FLASHCARD_REPOSITORY } from './domain/repositories/flashcard.repository.interface';
import { VocabularyWordRepository } from './infrastructure/repositories/vocabulary-word.repository';
import { FolderRepository } from './infrastructure/repositories/folder.repository';
import { FlashcardRepository } from './infrastructure/repositories/flashcard.repository';
import { VOCABULARY_QUERY_REPOSITORY } from './application/ports/vocabulary-query.repository';
import { VocabularyQueryRepository } from './infrastructure/repositories/vocabulary-query.repository';

import { LearnerTimeZoneModule } from '../../shared/infrastructure/learner-time-zone/learner-time-zone.module';
import { RecordReviewsHandler } from './application/commands/record-reviews.handler';
import { ResetWordHandler } from './application/commands/reset-word.handler';
import { UndoReviewHandler } from './application/commands/undo-review.handler';
import { UpdateStudySettingsHandler } from './application/commands/update-study-settings.handler';
import { LEARNER_CALENDARS } from './application/ports/learner-calendar';
import { STUDY_PREFERENCES_REPOSITORY } from './application/ports/study-preferences.repository';
import { STUDY_QUEUE_REPOSITORY } from './application/ports/study-queue.repository';
import { GetStudyForecastHandler } from './application/queries/get-study-forecast.handler';
import { GetStudyQueueHandler } from './application/queries/get-study-queue.handler';
import { GetStudySettingsHandler } from './application/queries/get-study-settings.handler';
import { MemoryScheduler } from './domain/memory/memory-scheduler';
import { STUDY_SETTINGS_REPOSITORY } from './domain/repositories/study-settings.repository.interface';
import { WORD_MEMORY_REPOSITORY } from './domain/repositories/word-memory.repository.interface';
import { LearnerCalendars } from './infrastructure/learner-calendars';
import { MemoryConversionCheck } from './infrastructure/memory-conversion/memory-conversion.check';
import { StudyPreferencesRepository } from './infrastructure/repositories/study-preferences.repository';
import { StudyQueueRepository } from './infrastructure/repositories/study-queue.repository';
import { StudySettingsRepository } from './infrastructure/repositories/study-settings.repository';
import { WordMemoryRepository } from './infrastructure/repositories/word-memory.repository';
import { StudyController } from './presentation/http/study.controller';
import { WordRelationEntity } from './infrastructure/entities/word-relation.entity';
import { MemoryConversionEntity } from './infrastructure/entities/memory-conversion.entity';
import { MemoryStateEntity } from './infrastructure/entities/memory-state.entity';
import { ReviewLogEntity } from './infrastructure/entities/review-log.entity';
import { SchedulerConfigEntity } from './infrastructure/entities/scheduler-config.entity';
import { StudySettingsEntity } from './infrastructure/entities/study-settings.entity';
import { AuditLogModule } from '../iam/infrastructure/audit/audit-log.module';
import { MediaModule } from '../media/media.module';

@Module({
  imports: [
    CqrsModule,
    LearnerTimeZoneModule,
    AuditLogModule,
    MediaModule,
    TypeOrmModule.forFeature([
      WordEntity,
      DefinitionEntity,
      ExampleEntity,
      FolderEntity,
      FlashcardEntity,
      TopicEntity,
      UserProgressEntity,
      SeedVersionEntity,
      SeedExclusionEntity,
      WordRelationEntity,
      SchedulerConfigEntity,
      MemoryStateEntity,
      ReviewLogEntity,
      StudySettingsEntity,
      MemoryConversionEntity,
      ContentReportEntity,
    ]),
  ],
  controllers: [
    VocabularyController,
    AdminWordController,
    AdminReviewController,
    AdminFolderController,
    AdminImportController,
    AdminReportController,
    ContentReportController,
    StudyController,
  ],
  providers: [
    CreateFolderHandler,
    CreateFlashcardHandler,
    GetVocabularyWordByIdHandler,
    ListWordsHandler,
    ListFoldersHandler,
    GetFolderByIdHandler,
    GetVocabularyOverviewHandler,
    CreateWordHandler,
    UpdateWordHandler,
    SetWordLevelHandler,
    BulkDeleteWordsHandler,
    SubmitReviewsHandler,
    ListAdminWordsHandler,
    GetAdminWordHandler,
    GetWordImpactHandler,
    GetBulkWordImpactHandler,
    ListAdminReviewsHandler,
    GetContentSummaryHandler,
    ...ADMIN_FOLDER_COMMAND_HANDLERS,
    ...ADMIN_FOLDER_QUERY_HANDLERS,
    ...ADMIN_WORD_IMPORT_HANDLERS,
    ...CONTENT_REPORT_HANDLERS,
    ...STUDY_PREFERENCES_HANDLERS,
    { provide: ADMIN_WORD_REPOSITORY, useClass: AdminWordRepository },
    { provide: ADMIN_REVIEW_REPOSITORY, useClass: AdminReviewRepository },
    { provide: ADMIN_FOLDER_REPOSITORY, useClass: AdminFolderRepository },
    {
      provide: ADMIN_WORD_IMPORT_REPOSITORY,
      useClass: AdminWordImportRepository,
    },
    {
      provide: CONTENT_REPORT_REPOSITORY,
      useClass: ContentReportRepository,
    },
    UpdateFolderHandler,
    DeleteFolderHandler,
    DeleteFlashcardHandler,
    ListFolderTopicsHandler,
    ListAllTopicsHandler,
    ListFolderFlashcardsHandler,
    RecordReviewsHandler,
    UndoReviewHandler,
    ResetWordHandler,
    GetStudyForecastHandler,
    GetStudyQueueHandler,
    GetStudySettingsHandler,
    UpdateStudySettingsHandler,
    MemoryConversionCheck,
    {
      provide: VOCABULARY_WORD_REPOSITORY,
      useClass: VocabularyWordRepository,
    },
    {
      provide: FOLDER_REPOSITORY,
      useClass: FolderRepository,
    },
    {
      provide: FLASHCARD_REPOSITORY,
      useClass: FlashcardRepository,
    },
    {
      provide: MemoryScheduler,
      useFactory: () => MemoryScheduler.create(),
    },
    {
      provide: LEARNER_CALENDARS,
      useClass: LearnerCalendars,
    },
    {
      provide: WORD_MEMORY_REPOSITORY,
      useClass: WordMemoryRepository,
    },
    {
      provide: STUDY_SETTINGS_REPOSITORY,
      useClass: StudySettingsRepository,
    },
    {
      provide: STUDY_PREFERENCES_REPOSITORY,
      useClass: StudyPreferencesRepository,
    },
    {
      provide: STUDY_QUEUE_REPOSITORY,
      useClass: StudyQueueRepository,
    },
    {
      provide: VOCABULARY_QUERY_REPOSITORY,
      useClass: VocabularyQueryRepository,
    },
  ],
  exports: [VOCABULARY_WORD_REPOSITORY],
})
export class VocabularyModule {}
