import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, MoreThan, Repository } from 'typeorm';
import type {
  AccountAccess,
  IAccountAccessRepository,
} from '../../../../shared/application/ports/account-access.repository';
import {
  includesAdmin,
  resolvePermissions,
} from '../../domain/role-permissions';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class AccountAccessRepository implements IAccountAccessRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  async findActive(
    userId: string,
    sessionId: string,
  ): Promise<AccountAccess | null> {
    // findOne would add a query, because it limits rows before joining.
    const [user] = await this.userRepository.find({
      select: {
        id: true,
        roleAssignments: {
          id: true,
          role: { id: true, code: true, name: true, permissions: true },
        },
      },
      where: {
        id: userId,
        lockedAt: IsNull(),
        deletedAt: IsNull(),
        sessions: { id: sessionId, expiresAt: MoreThan(new Date()) },
      },
      relations: { roleAssignments: { role: true } },
      relationLoadStrategy: 'join',
    });
    if (!user) return null;

    const roles = user.roleAssignments.map(({ role }) => role);
    return {
      isAdmin: includesAdmin(roles),
      roles: roles.map(({ id, name }) => ({ id, name })),
      permissions: resolvePermissions(roles),
    };
  }
}
