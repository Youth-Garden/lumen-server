import { Column, Entity, OneToMany } from 'typeorm';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { AuthProvider } from '../../domain/enums/auth-provider.enum';
import { DEFAULT_TIME_ZONE } from '../../../../shared/constants/time-zone.constants';
import { TimeZoneMode } from '../../domain/enums/time-zone-mode.enum';
import { SessionEntity } from './session.entity';
import { UserRoleEntity } from './user-role.entity';

@Entity('iam_users')
export class UserEntity extends BaseEntity {
  @Column({ unique: true })
  email: string;

  @Column({ type: 'enum', enum: AuthProvider, default: AuthProvider.EMAIL })
  authProvider: AuthProvider;

  @Column({ type: 'varchar', nullable: true })
  providerId: string | null;

  @Column({ type: 'varchar', nullable: true })
  fullName: string | null;

  @Column({ type: 'varchar', nullable: true })
  avatarUrl: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  avatarStorageKey: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'uuid', nullable: true })
  planId: string | null;

  @Column({ type: 'varchar', length: 64, default: DEFAULT_TIME_ZONE })
  timeZone: string;

  @Column({ type: 'varchar', length: 6, default: TimeZoneMode.AUTO })
  timeZoneMode: TimeZoneMode;

  @Column({ type: 'varchar', length: 2, default: Locale.VI })
  language: Locale;

  @Column({ type: 'timestamp', nullable: true })
  lockedAt: Date | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  lockedReason: string | null;

  @OneToMany(() => UserRoleEntity, (assignment) => assignment.user)
  roleAssignments: UserRoleEntity[];

  @OneToMany(() => SessionEntity, (session) => session.user)
  sessions: SessionEntity[];
}
