import type { EntityManager } from 'typeorm';
import { RoleEntity } from '../../contexts/iam/infrastructure/entities/role.entity';
import { UserRoleEntity } from '../../contexts/iam/infrastructure/entities/user-role.entity';
import { UserEntity } from '../../contexts/iam/infrastructure/entities/user.entity';
import { MaterialEntity } from '../../contexts/material/infrastructure/entities/material.entity';
import { TranscriptEntity } from '../../contexts/material/infrastructure/entities/transcript.entity';
import { toDayInZone } from '../../shared/utils';
import { ActivityEntity } from '../../contexts/progress/infrastructure/entities/activity.entity';
import { LearningProfileEntity } from '../../contexts/progress/infrastructure/entities/learning-profile.entity';
import { materialMockData } from '../material-data';
import { progressData } from '../progress-data';
import { userData } from '../user-data';

const DEMO_LEARNER_EMAIL = 'student@lumen.com';
const ACTIVITY_SPACING_MS = 3_600_000;

export async function seedDemoData(manager: EntityManager): Promise<void> {
  await seedUsers(manager);
  await seedRoleAssignments(manager);
  await seedMaterials(manager);
  await seedLearnerProgress(manager);
}

async function seedUsers(manager: EntityManager): Promise<void> {
  const repository = manager.getRepository(UserEntity);
  const existing = new Set((await repository.find()).map((user) => user.email));
  const missing = userData
    .filter((user) => !existing.has(user.email))
    .map((user) =>
      repository.create({
        email: user.email,
        fullName: user.fullName,
      }),
    );
  await repository.save(missing);
  console.log(
    `Demo users: ${missing.length} added, ${userData.length - missing.length} kept.`,
  );
}

async function seedRoleAssignments(manager: EntityManager): Promise<void> {
  const roles = await manager.getRepository(RoleEntity).find();
  const users = await manager.getRepository(UserEntity).find();
  const assignments = userData
    .filter(({ roleCode }) => roleCode)
    .map(({ email, roleCode }) => ({
      userId: users.find((user) => user.email === email)?.id,
      roleId: roles.find((role) => role.code === roleCode)?.id,
    }));
  await manager
    .createQueryBuilder()
    .insert()
    .into(UserRoleEntity)
    .values(assignments)
    .orIgnore()
    .execute();
  console.log(`Demo staff: ${assignments.length} people with a role.`);
}

async function seedMaterials(manager: EntityManager): Promise<void> {
  const materials = manager.getRepository(MaterialEntity);
  const transcripts = manager.getRepository(TranscriptEntity);
  const existing = new Set(
    (await materials.find()).map((material) => material.title.en),
  );
  const missing = materialMockData.filter((data) => !existing.has(data.title));
  for (const data of missing) {
    const material = await materials.save(
      materials.create({
        title: { en: data.title },
        description: { en: data.description },
        type: data.type,
        level: data.level,
        mediaUrl: data.mediaUrl,
        thumbnailUrl: data.thumbnailUrl,
        tags: data.tags,
        duration: data.duration,
      }),
    );
    await transcripts.save(
      data.transcripts.map((line) =>
        transcripts.create({
          materialId: material.id,
          sequenceNumber: line.sequenceNumber,
          text: { en: line.text, vi: line.translation },
          startTime: line.startTime,
          endTime: line.endTime,
        }),
      ),
    );
  }
  console.log(
    `Demo materials: ${missing.length} added, ${materialMockData.length - missing.length} kept.`,
  );
}

async function seedLearnerProgress(manager: EntityManager): Promise<void> {
  const learner = await manager
    .getRepository(UserEntity)
    .findOneByOrFail({ email: DEMO_LEARNER_EMAIL });
  const profiles = manager.getRepository(LearningProfileEntity);
  if (await profiles.existsBy({ userId: learner.id })) {
    console.log('Demo progress: kept.');
    return;
  }
  await profiles.save(
    profiles.create({
      ...progressData.learningProfile,
      userId: learner.id,
      lastActivityDate: toDayInZone(new Date(), learner.timeZone),
    }),
  );
  const activities = manager.getRepository(ActivityEntity);
  await activities.save(
    progressData.activities.map((activity, index) => {
      const timestamp = new Date(Date.now() - index * ACTIVITY_SPACING_MS);
      return activities.create({
        ...activity,
        userId: learner.id,
        timestamp,
        localDate: toDayInZone(timestamp, learner.timeZone),
      });
    }),
  );
  console.log(
    `Demo progress: 1 profile and ${progressData.activities.length} activities added.`,
  );
}
