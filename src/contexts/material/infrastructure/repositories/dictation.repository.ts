import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { ActivityType, MaterialType } from '../../domain/enums/material.enum';
import type {
  DictationAttempt,
  DictationLesson,
  IDictationRepository,
  SavedAttempt,
} from '../../domain/repositories/dictation.repository.interface';
import { ActivityLogEntity } from '../entities/activity-log.entity';
import { MaterialEntity } from '../entities/material.entity';

@Injectable()
export class DictationRepository implements IDictationRepository {
  constructor(
    @InjectRepository(MaterialEntity)
    private readonly materialRepository: Repository<MaterialEntity>,
  ) {}

  async findLesson(materialId: string): Promise<DictationLesson | null> {
    const [material] = await this.materialRepository.find({
      where: { id: materialId, type: MaterialType.AUDIO, slug: Not(IsNull()) },
      relations: { transcripts: true },
      order: { transcripts: { sequenceNumber: 'ASC' } },
    });
    if (!material || material.transcripts.length === 0) return null;
    return {
      id: material.id,
      title: material.title,
      sentences: material.transcripts.map(({ id, sequenceNumber, text }) => ({
        id,
        sequenceNumber,
        text,
      })),
    };
  }

  async saveAttempt({
    userId,
    materialId,
    score,
    day,
  }: DictationAttempt): Promise<SavedAttempt> {
    return this.materialRepository.manager.transaction(async (manager) => {
      const logs = manager.getRepository(ActivityLogEntity);
      const attempt = {
        userId,
        materialId,
        score,
        activityType: ActivityType.DICTATION,
      };
      // The unique key lets only one of several simultaneous attempts through.
      const rewarded = await logs
        .createQueryBuilder()
        .insert()
        .values({ ...attempt, rewardedOn: day })
        .orIgnore()
        .returning('id')
        .execute();
      const isRewarded = (rewarded.raw as unknown[]).length > 0;
      if (!isRewarded) await logs.insert({ ...attempt, rewardedOn: null });

      const best = await logs
        .createQueryBuilder('log')
        .select('max(log.score)', 'score')
        .where({ userId, materialId })
        .getRawOne<{ score: number }>();
      return { isRewarded, bestScore: best?.score ?? score };
    });
  }
}
