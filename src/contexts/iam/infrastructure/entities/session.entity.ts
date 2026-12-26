import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { Entity, Column, ManyToOne, JoinColumn, Index, Unique } from 'typeorm';
import { UserEntity } from './user.entity';

@Entity('iam_sessions')
@Unique('uq_sessions_refresh_token_hash', ['refreshTokenHash'])
@Index('idx_sessions_user_id', ['userId'])
export class SessionEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 64 })
  refreshTokenHash: string;

  @Column({ type: 'varchar', nullable: true })
  userAgent: string | null;

  @Column({ type: 'varchar', nullable: true })
  ipAddress: string | null;

  @Column({ type: 'timestamptz' })
  lastUsedAt: Date;

  @Column()
  expiresAt: Date;

  @ManyToOne(() => UserEntity, (user) => user.sessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: UserEntity;
}
