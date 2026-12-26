import type { StudyMode } from '../../domain/memory/study-queue';
import type { StudyScope } from '../ports/study-queue.repository';

export class GetStudyQueueQuery {
  constructor(
    public readonly scope: StudyScope,
    public readonly mode: StudyMode,
    public readonly limit: number,
    public readonly newLimit: number | undefined,
    public readonly ignoreDailyLimits: boolean,
  ) {}
}
