export enum MarketingAudience {
  ALL = 'ALL',
  NEW = 'NEW',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export const MARKETING_AUDIENCES: readonly MarketingAudience[] = [
  MarketingAudience.ALL,
  MarketingAudience.NEW,
  MarketingAudience.ACTIVE,
  MarketingAudience.INACTIVE,
];

export enum MarketingPublishStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  PAUSED = 'PAUSED',
}

export enum BroadcastStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  SENDING = 'SENDING',
  SENT = 'SENT',
}

export enum BannerEventType {
  VIEW = 'VIEW',
  CLICK = 'CLICK',
}
