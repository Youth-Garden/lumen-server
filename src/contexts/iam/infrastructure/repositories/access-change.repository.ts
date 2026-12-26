import { Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { AUDIT_LOG_WRITER } from '../../../../shared/application/ports/audit-log.writer';
import type {
  AuditEntry,
  IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import type { Permission } from '../../../../shared/constants/enums';
import { AppException, CommonEx } from '../../../../shared/domain/exceptions';
import { isConstraintViolation } from '../../../../shared/infrastructure/database/constraint-violation';
import type {
  AccessChange,
  AccountChanges,
  IAccessChangeRepository,
} from '../../application/ports/access-change.repository';
import type {
  AccessCaller,
  ManagedAccount,
  ManagedRole,
  RoleContent,
} from '../../domain/access-rules';
import { IAM_ADVISORY_LOCK_ID } from '../../domain/constants/iam.constants';
import { SystemRole } from '../../domain/enums/system-role.enum';
import { AccessEx } from '../../domain/exceptions/access.exception';
import {
  includesAdmin,
  resolvePermissions,
} from '../../domain/role-permissions';
import { RoleEntity } from '../entities/role.entity';
import { SessionEntity } from '../entities/session.entity';
import { UserRoleEntity } from '../entities/user-role.entity';
import { UserEntity } from '../entities/user.entity';
import { toManagedRole } from './role.mapper';

const ROLE_NAME_INDEXES = ['uq_iam_roles_name_en', 'uq_iam_roles_name_vi'];

@Injectable()
export class AccessChangeRepository implements IAccessChangeRepository {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(AUDIT_LOG_WRITER) private readonly auditLog: IAuditLogWriter,
  ) {}

  async run<T>(
    callerId: string,
    permission: Permission,
    change: (access: AccessChange) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        await manager.query('SELECT pg_advisory_xact_lock($1)', [
          IAM_ADVISORY_LOCK_ID,
        ]);
        const caller = await findCaller(manager, callerId);
        if (!caller?.permissions.includes(permission)) {
          throw new AppException(CommonEx.Forbidden);
        }

        const result = await change(
          new TransactionalAccessChange(caller, manager, this.auditLog),
        );

        if (!(await hasActiveAdmin(manager))) {
          throw new AppException(AccessEx.LastAdmin);
        }
        return result;
      });
    } catch (error) {
      if (ROLE_NAME_INDEXES.some((name) => isConstraintViolation(error, name)))
        throw new AppException(AccessEx.RoleNameTaken);
      throw error;
    }
  }
}

class TransactionalAccessChange implements AccessChange {
  constructor(
    readonly caller: AccessCaller,
    private readonly manager: EntityManager,
    private readonly auditLog: IAuditLogWriter,
  ) {}

  async findRole(roleId: string): Promise<ManagedRole | null> {
    const role = await this.manager.findOneBy(RoleEntity, { id: roleId });
    return role && toManagedRole(role);
  }

  countRoles(): Promise<number> {
    return this.manager.count(RoleEntity);
  }

  async insertRole(content: RoleContent): Promise<string> {
    const role = await this.manager.save(
      this.manager.create(RoleEntity, { ...content, code: null }),
    );
    return role.id;
  }

  async updateRole(roleId: string, content: RoleContent): Promise<void> {
    const role = await this.manager.findOneByOrFail(RoleEntity, { id: roleId });
    await this.manager.save(
      Object.assign(role, content, { version: role.version + 1 }),
    );
  }

  async deleteRole(roleId: string): Promise<void> {
    await this.manager.delete(RoleEntity, roleId);
  }

  isRoleAssigned(roleId: string): Promise<boolean> {
    return this.manager.existsBy(UserRoleEntity, { roleId });
  }

  async findAccount(
    email: string,
  ): Promise<{ id: string; isLocked: boolean } | null> {
    const user = await this.manager
      .createQueryBuilder(UserEntity, 'user')
      .where('LOWER(user.email) = LOWER(:email)', { email })
      .andWhere('user.deletedAt IS NULL')
      .getOne();
    return user && { id: user.id, isLocked: user.lockedAt !== null };
  }

  async assignRole(userId: string, roleId: string): Promise<boolean> {
    if (await this.manager.existsBy(UserRoleEntity, { userId, roleId })) {
      return false;
    }
    await this.manager.save(
      this.manager.create(UserRoleEntity, { userId, roleId }),
    );
    return true;
  }

  async unassignRole(userId: string, roleId: string): Promise<boolean> {
    const { affected } = await this.manager.delete(UserRoleEntity, {
      userId,
      roleId,
    });
    return Boolean(affected);
  }

  async findAccountById(userId: string): Promise<ManagedAccount | null> {
    const user = await this.manager.findOne(UserEntity, {
      where: { id: userId, deletedAt: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    if (!user) return null;
    return {
      id: user.id,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      avatarStorageKey: user.avatarStorageKey,
      isLocked: user.lockedAt !== null,
      lockedReason: user.lockedReason,
      isStaff: await this.manager.existsBy(UserRoleEntity, { userId }),
    };
  }

  async updateAccount(userId: string, changes: AccountChanges): Promise<void> {
    const user = await this.manager.findOneByOrFail(UserEntity, { id: userId });
    await this.manager.save(Object.assign(user, changes));
  }

  async endSessions(userId: string): Promise<number> {
    const { affected } = await this.manager.delete(SessionEntity, { userId });
    return affected ?? 0;
  }

  audit(entry: AuditEntry): Promise<void> {
    return this.auditLog.write(this.manager, entry);
  }
}

async function findCaller(
  manager: EntityManager,
  userId: string,
): Promise<AccessCaller | null> {
  const [user] = await manager.find(UserEntity, {
    where: { id: userId, lockedAt: IsNull(), deletedAt: IsNull() },
    relations: { roleAssignments: { role: true } },
  });
  if (!user) return null;
  const roles = user.roleAssignments.map(({ role }) => role);
  return {
    userId,
    isAdmin: includesAdmin(roles),
    permissions: resolvePermissions(roles),
    roleIds: roles.map(({ id }) => id),
  };
}

function hasActiveAdmin(manager: EntityManager): Promise<boolean> {
  return manager.exists(UserRoleEntity, {
    where: {
      role: { code: SystemRole.ADMIN },
      user: { lockedAt: IsNull(), deletedAt: IsNull() },
    },
  });
}
