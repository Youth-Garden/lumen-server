import type { I18nString } from '../../../../shared/domain/types/translation.type';

export const BADGE_REPOSITORY = Symbol('BADGE_REPOSITORY');

export interface BadgeInfo {
  code: string;
  name: I18nString;
  description: I18nString;
  icon: string;
}

export interface IBadgeRepository {
  findAll(): Promise<BadgeInfo[]>;
}
