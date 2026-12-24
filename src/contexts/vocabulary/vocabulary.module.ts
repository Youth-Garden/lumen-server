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
import { CreateVocabularyWordHandler } from './application/commands/create-vocabulary-word.handler';
import { CreateFolderHandler } from './application/commands/create-folder.handler';
import { CreateFlashcardHandler } from './application/commands/create-flashcard.handler';
import { GetVocabularyWordByIdHandler } from './application/queries/get-vocabulary-word-by-id.handler';
import { ListWordsHandler } from './application/queries/list-words.handler';
import { ListFoldersHandler } from './application/queries/list-folders.handler';
import { GetFolderByIdHandler } from './application/queries/get-folder-by-id.handler';
import { GetVocabularyOverviewHandler } from './application/queries/get-vocabulary-overview.handler';
import { UpdateVocabularyWordHandler } from './application/commands/update-vocabulary-word.handler';
import { DeleteVocabularyWordHandler } from './application/commands/delete-vocabulary-word.handler';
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
import { STUDY_QUEUE_REPOSITORY } from './application/ports/study-queue.repository';
import { GetStudyQueueHandler } from './application/queries/get-study-queue.handler';
import { GetStudySettingsHandler } from './application/queries/get-study-settings.handler';
import { MemoryScheduler } from './domain/memory/memory-scheduler';
import { STUDY_SETTINGS_REPOSITORY } from './domain/repositories/study-settings.repository.interface';
import { WORD_MEMORY_REPOSITORY } from './domain/repositories/word-memory.repository.interface';
import { LearnerCalendars } from './infrastructure/learner-calendars';
import { MemoryConversionCheck } from './infrastructure/memory-conversion/memory-conversion.check';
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

@Module({
  imports: [
    CqrsModule,
    LearnerTimeZoneModule,
    AuditLogModule,
    TypeOrmModule.forFeature([
      WordEntity,
      DefinitionEntity,
      ExampleEntity,
      FolderEntity,
      FlashcardEntity,
      TopicEntity,
      UserProgressEntity,
      SeedVersionEntity,
      WordRelationEntity,
      SchedulerConfigEntity,
      MemoryStateEntity,
      ReviewLogEntity,
      StudySettingsEntity,
      MemoryConversionEntity,
    ]),
  ],
  controllers: [VocabularyController, StudyController],
  providers: [
    CreateVocabularyWordHandler,
    CreateFolderHandler,
    CreateFlashcardHandler,
    GetVocabularyWordByIdHandler,
    ListWordsHandler,
    ListFoldersHandler,
    GetFolderByIdHandler,
    GetVocabularyOverviewHandler,
    UpdateVocabularyWordHandler,
    DeleteVocabularyWordHandler,
    UpdateFolderHandler,
    DeleteFolderHandler,
    DeleteFlashcardHandler,
    ListFolderTopicsHandler,
    ListAllTopicsHandler,
    ListFolderFlashcardsHandler,
    RecordReviewsHandler,
    UndoReviewHandler,
    ResetWordHandler,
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
