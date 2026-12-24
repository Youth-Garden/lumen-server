import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { RoleEntity } from './role.entity';
import { UserEntity } from './user.entity';

@Entity('iam_user_roles')
@Unique('uq_iam_user_roles_user_role', ['userId', 'roleId'])
@Index('idx_iam_user_roles_role', ['roleId'])
export class UserRoleEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  roleId: string;

  @ManyToOne(() => UserEntity, (user) => user.roleAssignments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'userId',
    foreignKeyConstraintName: 'fk_iam_user_roles_user',
  })
  user: UserEntity;

  @ManyToOne(() => RoleEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'roleId',
    foreignKeyConstraintName: 'fk_iam_user_roles_role',
  })
  role: RoleEntity;
}
