import { EntityManager } from 'typeorm';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { AuditLogWriter } from '../audit/audit-log.writer';
import { IAM_ADVISORY_LOCK_ID } from '../../domain/constants/iam.constants';
import { SystemRole } from '../../domain/enums/system-role.enum';
import { AuditLogEntity } from '../entities/audit-log.entity';
import { RoleEntity } from '../entities/role.entity';
import { SessionEntity } from '../entities/session.entity';
import { UserRoleEntity } from '../entities/user-role.entity';
import { UserEntity } from '../entities/user.entity';

export const ADMIN_ENTITIES = [
  UserEntity,
  SessionEntity,
  RoleEntity,
  UserRoleEntity,
  AuditLogEntity,
];

const EMAIL_FLAG = '--email=';
const ADDITIONAL_FLAG = '--additional';

export interface GrantAdminOptions {
  email: string;
  additional: boolean;
}

export function parseGrantAdminArgs(args: string[]): GrantAdminOptions {
  const email = args
    .find((arg) => arg.startsWith(EMAIL_FLAG))
    ?.slice(EMAIL_FLAG.length)
    .trim()
    .toLowerCase();
  const unknown = args.filter(
    (arg) => !arg.startsWith(EMAIL_FLAG) && arg !== ADDITIONAL_FLAG,
  );
  if (!email || unknown.length > 0) {
    throw new Error('Usage: admin:grant --email=<email> [--additional]');
  }
  return { email, additional: args.includes(ADDITIONAL_FLAG) };
}

export async function grantAdmin(
  manager: EntityManager,
  { email, additional }: GrantAdminOptions,
): Promise<string[]> {
  await manager.query('SELECT pg_advisory_xact_lock($1)', [
    IAM_ADVISORY_LOCK_ID,
  ]);

  const user = await manager
    .createQueryBuilder(UserEntity, 'user')
    .where('LOWER(user.email) = :email', { email })
    .getOne();
  if (!user || user.isDeleted()) {
    throw new Error('No account has this email. Sign in to Lumen once first.');
  }
  if (user.lockedAt) throw new Error('This account is locked.');

  const admins = await findAdmins(manager);
  if (admins.some((admin) => admin.id === user.id)) {
    return ['This account is already an admin. Nothing was changed.'];
  }
  const hasActiveAdmin = admins.some(
    (admin) => !admin.lockedAt && !admin.isDeleted(),
  );
  if (hasActiveAdmin && !additional) {
    throw new Error(
      'An active admin already exists. Assign the role in the admin app, or pass --additional if that admin has lost access.',
    );
  }

  const role = await manager.findOneByOrFail(RoleEntity, {
    code: SystemRole.ADMIN,
  });
  await manager.insert(UserRoleEntity, { userId: user.id, roleId: role.id });
  await new AuditLogWriter().write(manager, {
    action: Permission.ROLE_ASSIGN,
    targetType: AuditTargetType.USER,
    targetId: user.id,
    before: null,
    after: { roleId: role.id, roleName: role.name.en },
  });
  return ['Admin role granted.'];
}

export async function listAdmins(manager: EntityManager): Promise<string[]> {
  const admins = await findAdmins(manager);
  if (admins.length === 0) return ['There is no admin.'];
  return admins.map((admin) => {
    const state = admin.isDeleted()
      ? 'deleted'
      : admin.lockedAt
        ? 'locked'
        : 'active';
    return `${admin.email} (${state})`;
  });
}

function findAdmins(manager: EntityManager): Promise<UserEntity[]> {
  return manager.find(UserEntity, {
    where: { roleAssignments: { role: { code: SystemRole.ADMIN } } },
    order: { email: 'ASC' },
  });
}
