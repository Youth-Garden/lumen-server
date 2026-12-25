import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../iam/infrastructure/audit/audit-log.module';
import { LearnerTimeZoneModule } from '../../shared/infrastructure/learner-time-zone/learner-time-zone.module';
import { SubmitDictationHandler } from './application/commands/submit-dictation.handler';
import { UpdateAdminMaterialHandler } from './application/commands/update-admin-material.handler';
import { ADMIN_MATERIAL_REPOSITORY } from './application/ports/admin-material.repository';
import { MATERIAL_QUERY_REPOSITORY } from './application/ports/material-query.repository';
import { GetAdminMaterialHandler } from './application/queries/get-admin-material.handler';
import { GetMaterialHandler } from './application/queries/get-material.handler';
import { ListAdminMaterialsHandler } from './application/queries/list-admin-materials.handler';
import { ListMaterialsHandler } from './application/queries/list-materials.handler';
import { DICTATION_REPOSITORY } from './domain/repositories/dictation.repository.interface';
import { ActivityLogEntity } from './infrastructure/entities/activity-log.entity';
import { MaterialEntity } from './infrastructure/entities/material.entity';
import { TranscriptEntity } from './infrastructure/entities/transcript.entity';
import { AdminMaterialRepository } from './infrastructure/repositories/admin-material.repository';
import { DictationRepository } from './infrastructure/repositories/dictation.repository';
import { MaterialQueryRepository } from './infrastructure/repositories/material-query.repository';
import { AdminMaterialController } from './presentation/http/admin-material.controller';
import { MaterialController } from './presentation/http/material.controller';

@Module({
  imports: [
    CqrsModule,
    AuditLogModule,
    LearnerTimeZoneModule,
    TypeOrmModule.forFeature([
      MaterialEntity,
      TranscriptEntity,
      ActivityLogEntity,
    ]),
  ],
  controllers: [MaterialController, AdminMaterialController],
  providers: [
    ListMaterialsHandler,
    GetMaterialHandler,
    SubmitDictationHandler,
    ListAdminMaterialsHandler,
    GetAdminMaterialHandler,
    UpdateAdminMaterialHandler,
    {
      provide: MATERIAL_QUERY_REPOSITORY,
      useClass: MaterialQueryRepository,
    },
    {
      provide: ADMIN_MATERIAL_REPOSITORY,
      useClass: AdminMaterialRepository,
    },
    {
      provide: DICTATION_REPOSITORY,
      useClass: DictationRepository,
    },
  ],
})
export class MaterialModule {}
