import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  And,
  FindOptionsWhere,
  In,
  IsNull,
  LessThan,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type {
  AuditLogFilter,
  AuditLogItem,
  IAuditLogRepository,
} from '../../application/ports/audit-log.repository';
import { AuditLogEntity } from '../entities/audit-log.entity';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class AuditLogRepository implements IAuditLogRepository {
  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly logRepository: Repository<AuditLogEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  async findPage(
    filter: AuditLogFilter,
  ): Promise<PaginatedResult<AuditLogItem>> {
    const { page, limit } = filter;
    const [logs, total] = await this.logRepository.findAndCount({
      where: toConditions(filter),
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const names = await this.findNames(
      logs.flatMap((log) => log.actorId ?? []),
    );

    const items = logs.map(({ actorType, actorId, ...log }) => ({
      ...log,
      actor: {
        type: actorType,
        id: actorId,
        fullName: (actorId && names.get(actorId)) || null,
      },
    }));
    return { items, total };
  }

  private async findNames(
    userIds: string[],
  ): Promise<Map<string, string | null>> {
    if (userIds.length === 0) return new Map();
    const users = await this.userRepository.find({
      select: { id: true, fullName: true },
      where: { id: In([...new Set(userIds)]), deletedAt: IsNull() },
    });
    return new Map(users.map(({ id, fullName }) => [id, fullName]));
  }
}

const EXACT_FILTERS = [
  'actorId',
  'targetId',
  'batchId',
  'action',
  'targetType',
] as const;

// TypeORM refuses conditions whose value is undefined.
function toConditions(
  filter: AuditLogFilter,
): FindOptionsWhere<AuditLogEntity> {
  const conditions: FindOptionsWhere<AuditLogEntity> = {};
  for (const field of EXACT_FILTERS) {
    const value = filter[field];
    if (value !== undefined) conditions[field] = value;
  }
  const times = [
    ...(filter.from ? [MoreThanOrEqual(filter.from)] : []),
    ...(filter.to ? [LessThan(filter.to)] : []),
  ];
  if (times.length > 0) conditions.createdAt = And(...times);
  return conditions;
}
