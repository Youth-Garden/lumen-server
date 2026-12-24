import { Activity } from '../../domain/entities/activity.entity';
import { ActivityEntity } from '../entities/activity.entity';

export function toActivityEntity(activity: Activity): ActivityEntity {
  const entity = new ActivityEntity();
  entity.id = activity.id;
  entity.userId = activity.userId;
  entity.type = activity.type;
  entity.title = activity.title;
  entity.description = activity.description;
  entity.xpEarned = activity.xpEarned;
  entity.durationMinutes = activity.durationMinutes;
  entity.timestamp = activity.timestamp;
  entity.localDate = activity.localDate;
  return entity;
}
