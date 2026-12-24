import { Column, Entity, Index, Unique } from 'typeorm';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';

@Entity('iam_roles')
@Unique('uq_iam_roles_code', ['code'])
@Index('uq_iam_roles_name_en', { synchronize: false })
@Index('uq_iam_roles_name_vi', { synchronize: false })
export class RoleEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 50, nullable: true })
  code: string | null;

  @Column({ type: 'jsonb' })
  name: I18nString;

  @Column({ type: 'jsonb', nullable: true })
  description: I18nString | null;

  @Column({ type: 'text', array: true, default: [] })
  permissions: string[];

  @Column({ type: 'integer', default: 1 })
  version: number;
}
