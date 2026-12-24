import type { EntityManager } from 'typeorm';
import { BadgeEntity } from '../../contexts/progress/infrastructure/entities/badge.entity';
import { badgeData } from '../badge-data';

export async function seedBadges(manager: EntityManager): Promise<void> {
  const repository = manager.getRepository(BadgeEntity);
  const existing = new Map(
    (await repository.find()).map((badge) => [badge.code, badge]),
  );
  const badges = badgeData.map((data) =>
    repository.merge(existing.get(data.code) ?? new BadgeEntity(), {
      code: data.code,
      name: { en: data.name },
      description: { en: data.description },
      icon: data.icon,
    }),
  );
  await repository.save(badges);
  console.log(`Badges: ${badges.length} added or updated.`);
}
