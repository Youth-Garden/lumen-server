import type { EntityManager } from 'typeorm';
import { BadgeEntity } from '../../contexts/progress/infrastructure/entities/badge.entity';
import type { SeedOptions } from '../support/run-seed-command';
import { badgeData } from '../badge-data';

export async function seedBadges(
  manager: EntityManager,
  { dryRun }: SeedOptions,
): Promise<void> {
  const repository = manager.getRepository(BadgeEntity);
  const existing = new Map(
    (await repository.find()).map((badge) => [badge.code, badge]),
  );
  const added = badgeData.filter(({ code }) => !existing.has(code)).length;
  const badges = badgeData.map((data) =>
    repository.merge(existing.get(data.code) ?? new BadgeEntity(), {
      code: data.code,
      name: { en: data.name },
      description: { en: data.description },
      icon: data.icon,
    }),
  );
  if (!dryRun) await repository.save(badges);
  console.log(`Badges: ${added} added, ${badges.length - added} checked.`);
}
