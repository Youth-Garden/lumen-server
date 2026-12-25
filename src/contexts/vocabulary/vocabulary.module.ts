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
import { ReviewFlashcardHandler } from './application/commands/review-flashcard.handler';
import { BatchReviewFlashcardsHandler } from './application/commands/batch-review-flashcards.handler';
import { GetVocabularyWordByIdHandler } from './application/queries/get-vocabulary-word-by-id.handler';
import { ListWordsHandler } from './application/queries/list-words.handler';
import { ListFoldersHandler } from './application/queries/list-folders.handler';
import { GetFolderByIdHandler } from './application/queries/get-folder-by-id.handler';
import { ListDueWordsHandler } from './application/queries/list-due-words.handler';
import { GetVocabularyOverviewHandler } from './application/queries/get-vocabulary-overview.handler';
import { CreateWordHandler } from './application/commands/create-word.handler';
import { SetWordLevelHandler } from './application/commands/set-word-level.handler';
import { UpdateWordHandler } from './application/commands/update-word.handler';
import { GetAdminWordHandler } from './application/queries/get-admin-word.handler';
import { ListAdminWordsHandler } from './application/queries/list-admin-words.handler';
import { ADMIN_WORD_REPOSITORY } from './application/ports/admin-word.repository';
import { AdminWordRepository } from './infrastructure/repositories/admin-word.repository';
import { AdminWordController } from './presentation/http/admin-word.controller';
import { SeedExclusionEntity } from './infrastructure/entities/seed-exclusion.entity';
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
import { USER_PROGRESS_REPOSITORY } from './domain/repositories/user-progress.repository.interface';
import { VocabularyWordRepository } from './infrastructure/repositories/vocabulary-word.repository';
import { FolderRepository } from './infrastructure/repositories/folder.repository';
import { FlashcardRepository } from './infrastructure/repositories/flashcard.repository';
import { UserProgressRepository } from './infrastructure/repositories/user-progress.repository';
import { VOCABULARY_QUERY_REPOSITORY } from './application/ports/vocabulary-query.repository';
import { VocabularyQueryRepository } from './infrastructure/repositories/vocabulary-query.repository';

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
    ]),
  ],
  controllers: [VocabularyController, AdminWordController],
  providers: [
    CreateFolderHandler,
    CreateFlashcardHandler,
    ReviewFlashcardHandler,
    BatchReviewFlashcardsHandler,
    GetVocabularyWordByIdHandler,
    ListWordsHandler,
    ListFoldersHandler,
    GetFolderByIdHandler,
    ListDueWordsHandler,
    GetVocabularyOverviewHandler,
    CreateWordHandler,
    UpdateWordHandler,
    SetWordLevelHandler,
    DeleteVocabularyWordHandler,
    ListAdminWordsHandler,
    GetAdminWordHandler,
    { provide: ADMIN_WORD_REPOSITORY, useClass: AdminWordRepository },
    UpdateFolderHandler,
    DeleteFolderHandler,
    DeleteFlashcardHandler,
    ListFolderTopicsHandler,
    ListAllTopicsHandler,
    ListFolderFlashcardsHandler,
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
      provide: USER_PROGRESS_REPOSITORY,
      useClass: UserProgressRepository,
    },
    {
      provide: VOCABULARY_QUERY_REPOSITORY,
      useClass: VocabularyQueryRepository,
    },
  ],
  exports: [VOCABULARY_WORD_REPOSITORY],
})
export class VocabularyModule {}
