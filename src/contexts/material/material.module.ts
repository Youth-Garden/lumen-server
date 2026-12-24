import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LearnerTimeZoneModule } from '../../shared/infrastructure/learner-time-zone/learner-time-zone.module';
import { SubmitDictationHandler } from './application/commands/submit-dictation.handler';
import { MATERIAL_QUERY_REPOSITORY } from './application/ports/material-query.repository';
import { GetMaterialHandler } from './application/queries/get-material.handler';
import { ListMaterialsHandler } from './application/queries/list-materials.handler';
import { DICTATION_REPOSITORY } from './domain/repositories/dictation.repository.interface';
import { ActivityLogEntity } from './infrastructure/entities/activity-log.entity';
import { MaterialEntity } from './infrastructure/entities/material.entity';
import { TranscriptEntity } from './infrastructure/entities/transcript.entity';
import { DictationRepository } from './infrastructure/repositories/dictation.repository';
import { MaterialQueryRepository } from './infrastructure/repositories/material-query.repository';
import { MaterialController } from './presentation/http/material.controller';

@Module({
  imports: [
    CqrsModule,
    LearnerTimeZoneModule,
    TypeOrmModule.forFeature([
      MaterialEntity,
      TranscriptEntity,
      ActivityLogEntity,
    ]),
  ],
  controllers: [MaterialController],
  providers: [
    ListMaterialsHandler,
    GetMaterialHandler,
    SubmitDictationHandler,
    {
      provide: MATERIAL_QUERY_REPOSITORY,
      useClass: MaterialQueryRepository,
    },
    {
      provide: DICTATION_REPOSITORY,
      useClass: DictationRepository,
    },
  ],
})
export class MaterialModule {}
