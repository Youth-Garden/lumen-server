import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type {
  IRoleQueryRepository,
  RoleListItem,
  StaffFilter,
  StaffMember,
} from '../../application/ports/role-query.repository';
import { SystemRole } from '../../domain/enums/system-role.enum';
import { RoleEntity } from '../entities/role.entity';
import { UserRoleEntity } from '../entities/user-role.entity';
import { UserEntity } from '../entities/user.entity';
import { toManagedRole } from './role.mapper';

@Injectable()
export class RoleQueryRepository implements IRoleQueryRepository {
  constructor(
    @InjectRepository(RoleEntity)
    private readonly roleRepository: Repository<RoleEntity>,
    @InjectRepository(UserRoleEntity)
    private readonly assignmentRepository: Repository<UserRoleEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  async findRoles(): Promise<RoleListItem[]> {
    const [roles, counts] = await Promise.all([
      this.roleRepository
        .createQueryBuilder('role')
        .orderBy(`role.code IS NOT DISTINCT FROM '${SystemRole.ADMIN}'`, 'DESC')
        .addOrderBy(`LOWER(role.name ->> 'en')`, 'ASC')
        .getMany(),
      this.assignmentRepository
        .createQueryBuilder('assignment')
        .select('assignment.roleId', 'roleId')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('assignment.roleId')
        .getRawMany<{ roleId: string; count: number }>(),
    ]);
    const countByRole = new Map(
      counts.map(({ roleId, count }) => [roleId, count]),
    );
    return roles.map((role) => ({
      ...toManagedRole(role),
      memberCount: countByRole.get(role.id) ?? 0,
      updatedAt: role.updatedAt,
    }));
  }

  async findStaff({
    search,
    roleId,
    page,
    limit,
  }: StaffFilter): Promise<PaginatedResult<StaffMember>> {
    const query = this.userRepository
      .createQueryBuilder('user')
      .where('user.deletedAt IS NULL')
      .andWhere((outer) => {
        const assignment = outer
          .subQuery()
          .select('1')
          .from(UserRoleEntity, 'assignment')
          .where('assignment.userId = user.id');
        if (roleId) assignment.andWhere('assignment.roleId = :roleId');
        return `EXISTS ${assignment.getQuery()}`;
      })
      .setParameters({ roleId });
    if (search) {
      query.andWhere(
        '(user.email ILIKE :pattern OR user.fullName ILIKE :pattern)',
        { pattern: `%${search.replace(/[\\%_]/g, '\\$&')}%` },
      );
    }
    const [users, total] = await query
      .orderBy('user.email', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const assignments = await this.assignmentRepository.find({
      where: { userId: In(users.map(({ id }) => id)) },
      relations: { role: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    const items = users.map((user) => ({
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      avatarUrl: user.avatarUrl,
      isLocked: user.lockedAt !== null,
      roles: assignments
        .filter(({ userId }) => userId === user.id)
        .map(({ role }) => ({ id: role.id, name: role.name })),
    }));
    return { items, total };
  }
}
