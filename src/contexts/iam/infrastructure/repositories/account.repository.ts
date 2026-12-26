import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import {
  AUDIT_LOG_WRITER,
  AuditTargetType,
} from '../../../../shared/application/ports/audit-log.writer';
import type { IAuditLogWriter } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type {
  AccountContact,
  AccountDetail,
  AccountFilter,
  AccountSummary,
  IAccountRepository,
} from '../../application/ports/account.repository';
import { AccountStatus } from '../../domain/enums/account-status.enum';
import { maskEmail } from '../../domain/mask-email';
import { UserRoleEntity } from '../entities/user-role.entity';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class AccountRepository implements IAccountRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(UserRoleEntity)
    private readonly assignmentRepository: Repository<UserRoleEntity>,
    @Inject(AUDIT_LOG_WRITER) private readonly auditLog: IAuditLogWriter,
  ) {}

  async findPage({
    search,
    status,
    joinedFrom,
    joinedTo,
    sort,
    page,
    limit,
  }: AccountFilter): Promise<PaginatedResult<AccountSummary>> {
    const direction = sort.startsWith('-') ? 'DESC' : 'ASC';
    const query = this.userRepository
      .createQueryBuilder('user')
      .where('user.deletedAt IS NULL')
      .orderBy(`user.${sort.replace('-', '')}`, direction, 'NULLS LAST')
      .addOrderBy('user.id', direction)
      .skip((page - 1) * limit)
      .take(limit);
    if (search?.includes('@')) {
      query.andWhere('LOWER(user.email) = LOWER(:search)', { search });
    } else if (search) {
      query.andWhere('strpos(lower(user.fullName), lower(:search)) > 0', {
        search: search.normalize('NFC'),
      });
    }
    if (status === AccountStatus.ACTIVE) {
      query.andWhere('user.lockedAt IS NULL');
    }
    if (status === AccountStatus.LOCKED) {
      query.andWhere('user.lockedAt IS NOT NULL');
    }
    if (joinedFrom) {
      query.andWhere('user.createdAt >= :joinedFrom', { joinedFrom });
    }
    if (joinedTo) query.andWhere('user.createdAt < :joinedTo', { joinedTo });

    const [users, total] = await query.getManyAndCount();
    const staffIds = await this.findStaffIds(users.map(({ id }) => id));
    return {
      items: users.map((user) => toSummary(user, staffIds.has(user.id))),
      total,
    };
  }

  async findDetail(userId: string): Promise<AccountDetail | null> {
    const user = await this.findExisting(userId);
    if (!user) return null;
    const staffIds = await this.findStaffIds([userId]);
    return {
      ...toSummary(user, staffIds.has(userId)),
      authProvider: user.authProvider,
      timeZone: user.timeZone,
      lockedAt: user.lockedAt,
      lockedReason: user.lockedReason,
    };
  }

  async viewContact(userId: string): Promise<AccountContact | null> {
    const user = await this.findExisting(userId);
    if (!user) return null;
    await this.auditLog.write(this.userRepository.manager, {
      action: Permission.USER_READ_CONTACT,
      targetType: AuditTargetType.USER,
      targetId: userId,
      before: null,
      after: { viewed: ['email', 'phone'] },
    });
    return { email: user.email, phone: user.phone };
  }

  private findExisting(userId: string): Promise<UserEntity | null> {
    return this.userRepository.findOneBy({ id: userId, deletedAt: IsNull() });
  }

  private async findStaffIds(userIds: string[]): Promise<Set<string>> {
    const assignments = await this.assignmentRepository.find({
      select: { id: true, userId: true },
      where: { userId: In(userIds) },
    });
    return new Set(assignments.map(({ userId }) => userId));
  }
}

function toSummary(user: UserEntity, isStaff: boolean): AccountSummary {
  return {
    id: user.id,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    maskedEmail: maskEmail(user.email),
    createdAt: user.createdAt,
    isLocked: user.lockedAt !== null,
    isStaff,
  };
}
