import * as path from 'path';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { AuditLogEntity } from '../../src/contexts/iam/infrastructure/entities/audit-log.entity';
import { RoleEntity } from '../../src/contexts/iam/infrastructure/entities/role.entity';
import { SessionEntity } from '../../src/contexts/iam/infrastructure/entities/session.entity';
import { UserRoleEntity } from '../../src/contexts/iam/infrastructure/entities/user-role.entity';
import { UserEntity } from '../../src/contexts/iam/infrastructure/entities/user.entity';
import { readMigrationFiles } from '../../src/shared/infrastructure/database/migrations/migration-files';
import { createTestDatabase, TestDatabase } from './support/test-database';

const IAM_TABLES = [
  'iam_users',
  'iam_sessions',
  'iam_roles',
  'iam_user_roles',
  'iam_audit_logs',
];
const ROLLBACK_SQL = `
  CREATE TYPE "iam_users_role_enum" AS ENUM('USER', 'ADMIN');
  ALTER TABLE "iam_users" ADD COLUMN "role" "iam_users_role_enum" NOT NULL DEFAULT 'USER';
  UPDATE "iam_users" SET "role" = 'ADMIN' WHERE "id" IN (
    SELECT ur."userId" FROM "iam_user_roles" ur
    JOIN "iam_roles" r ON r."id" = ur."roleId" WHERE r."code" = 'ADMIN'
  );`;

describe('Migration 0009 on Postgres', () => {
  let database: TestDatabase;
  let dataSource: DataSource;

  beforeAll(async () => {
    database = await createTestDatabase();
    dataSource = await new DataSource({
      type: 'postgres',
      url: database.url,
      entities: [
        UserEntity,
        SessionEntity,
        RoleEntity,
        UserRoleEntity,
        AuditLogEntity,
      ],
    }).initialize();
  });

  afterAll(async () => {
    await dataSource?.destroy();
    await database?.drop();
  });

  const migrationSql = async () => {
    const files = await readMigrationFiles(
      path.join(__dirname, '../../migrations'),
    );
    return files.find(({ name }) => name.startsWith('0009_'))!.sql;
  };

  it('should match the entities', async () => {
    const { upQueries } = await dataSource.driver.createSchemaBuilder().log();

    const iamChanges = upQueries
      .map(({ query }) => query)
      .filter((query) => IAM_TABLES.some((table) => query.includes(table)));
    expect(iamChanges).toEqual([]);
  });

  it('should create the four roles of the spec', async () => {
    const roles = await dataSource.getRepository(RoleEntity).find();
    const byCode = new Map(roles.map((role) => [role.code, role.permissions]));

    expect([...byCode.keys()].sort()).toEqual([
      'ADMIN',
      'CONTENT',
      'CS',
      'MARKETING',
    ]);
    expect(byCode.get('ADMIN')).toEqual([]);
    expect(byCode.get('CS')).toHaveLength(6);
    expect(byCode.get('CONTENT')).toHaveLength(17);
    expect(byCode.get('CONTENT')).not.toContain('vocabulary.delete');
    expect(byCode.get('CONTENT')).not.toContain('folder.delete');
    expect(byCode.get('MARKETING')).toHaveLength(18);
  });

  it('should move only old admins to the ADMIN role and keep every session', async () => {
    const adminId = randomUUID();
    const learnerId = randomUUID();
    await dataSource.query(ROLLBACK_SQL);
    await dataSource.query(`
      DROP TABLE "iam_audit_logs", "iam_user_roles", "iam_roles";
      ALTER TABLE "iam_users" DROP COLUMN "lockedAt", DROP COLUMN "lockedReason";`);
    await dataSource.query(
      `INSERT INTO "iam_users" ("id", "email", "role") VALUES
        ($1, 'admin@example.com', 'ADMIN'), ($2, 'learner@example.com', 'USER')`,
      [adminId, learnerId],
    );
    await dataSource.query(
      `INSERT INTO "iam_sessions" ("userId", "refreshTokenHash", "lastUsedAt", "expiresAt")
       VALUES ($1, 'a', now(), now()), ($2, 'b', now(), now())`,
      [adminId, learnerId],
    );

    await dataSource.query(await migrationSql());

    const assignments = await dataSource
      .getRepository(UserRoleEntity)
      .find({ relations: { role: true } });
    expect(
      assignments.map(({ userId, role }) => ({ userId, code: role.code })),
    ).toEqual([{ userId: adminId, code: 'ADMIN' }]);
    expect(await dataSource.getRepository(UserEntity).count()).toBe(2);
    expect(await dataSource.getRepository(SessionEntity).count()).toBe(2);

    await dataSource.query(ROLLBACK_SQL);
    expect(
      await dataSource.query(
        `SELECT "id", "role" FROM "iam_users" ORDER BY "role"`,
      ),
    ).toEqual([
      { id: learnerId, role: 'USER' },
      { id: adminId, role: 'ADMIN' },
    ]);
  });
});
