import { DataSource } from 'typeorm';
import { withServerTimeZone } from '../../shared/infrastructure/database/postgres-options';
import { RoleEntity } from '../../contexts/iam/infrastructure/entities/role.entity';
import { SessionEntity } from '../../contexts/iam/infrastructure/entities/session.entity';
import { UserRoleEntity } from '../../contexts/iam/infrastructure/entities/user-role.entity';
import { UserEntity } from '../../contexts/iam/infrastructure/entities/user.entity';
import { MaterialEntity } from '../../contexts/material/infrastructure/entities/material.entity';
import { TranscriptEntity } from '../../contexts/material/infrastructure/entities/transcript.entity';
import { ActivityEntity } from '../../contexts/progress/infrastructure/entities/activity.entity';
import { BadgeEntity } from '../../contexts/progress/infrastructure/entities/badge.entity';
import { LearningProfileEntity } from '../../contexts/progress/infrastructure/entities/learning-profile.entity';
import { DefinitionEntity } from '../../contexts/vocabulary/infrastructure/entities/definition.entity';
import { ExampleEntity } from '../../contexts/vocabulary/infrastructure/entities/example.entity';
import { FlashcardEntity } from '../../contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../contexts/vocabulary/infrastructure/entities/folder.entity';
import { SeedVersionEntity } from '../../contexts/vocabulary/infrastructure/entities/seed-version.entity';
import { TopicEntity } from '../../contexts/vocabulary/infrastructure/entities/topic.entity';
import { UserProgressEntity } from '../../contexts/vocabulary/infrastructure/entities/user-progress.entity';
import { WordRelationEntity } from '../../contexts/vocabulary/infrastructure/entities/word-relation.entity';
import { WordEntity } from '../../contexts/vocabulary/infrastructure/entities/word.entity';
import type { SeedTarget } from './seed-environment';

export function createSeedDataSource(target: SeedTarget): DataSource {
  return new DataSource(
    withServerTimeZone({
      url: target.url,
      synchronize: false,
      entities: [
        UserEntity,
        RoleEntity,
        UserRoleEntity,
        SessionEntity,
        MaterialEntity,
        TranscriptEntity,
        ActivityEntity,
        BadgeEntity,
        LearningProfileEntity,
        FolderEntity,
        TopicEntity,
        WordEntity,
        DefinitionEntity,
        ExampleEntity,
        WordRelationEntity,
        FlashcardEntity,
        UserProgressEntity,
        SeedVersionEntity,
      ],
    }),
  );
}
