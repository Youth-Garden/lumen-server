import type { EntityManager } from 'typeorm';
import { Role } from '../../contexts/iam/domain/enums/role.enum';
import { UserEntity } from '../../contexts/iam/infrastructure/entities/user.entity';
import { MaterialEntity } from '../../contexts/material/infrastructure/entities/material.entity';
import { TranscriptEntity } from '../../contexts/material/infrastructure/entities/transcript.entity';
import { ActivityEntity } from '../../contexts/progress/infrastructure/entities/activity.entity';
import { LearningProfileEntity } from '../../contexts/progress/infrastructure/entities/learning-profile.entity';
import { materialMockData } from '../material-data';
import { progressData } from '../progress-data';
import { userData } from '../user-data';

const DEMO_LEARNER_EMAIL = 'student@lumen.com';
const ACTIVITY_SPACING_MS = 3_600_000;

export async function seedDemoData(manager: EntityManager): Promise<void> {
  await seedUsers(manager);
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
        role: user.role === 'ADMIN' ? Role.ADMIN : Role.USER,
      }),
    );
  await repository.save(missing);
  console.log(
    `Demo users: ${missing.length} added, ${userData.length - missing.length} kept.`,
  );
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
    profiles.create({ userId: learner.id, ...progressData.learningProfile }),
  );
  const activities = manager.getRepository(ActivityEntity);
  await activities.save(
    progressData.activities.map((activity, index) =>
      activities.create({
        ...activity,
        userId: learner.id,
        timestamp: new Date(Date.now() - index * ACTIVITY_SPACING_MS),
      }),
    ),
  );
  console.log(
    `Demo progress: 1 profile and ${progressData.activities.length} activities added.`,
  );
}
