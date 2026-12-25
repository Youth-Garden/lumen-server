import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { StudySettings } from '../../domain/memory/study-settings';
import type { IStudySettingsRepository } from '../../domain/repositories/study-settings.repository.interface';
import { StudySettingsEntity } from '../entities/study-settings.entity';

@Injectable()
export class StudySettingsRepository implements IStudySettingsRepository {
  constructor(
    @InjectRepository(StudySettingsEntity)
    private readonly repo: Repository<StudySettingsEntity>,
  ) {}

  async findByUserId(userId: string): Promise<StudySettings | null> {
    const entity = await this.repo.findOneBy({ userId });
    if (!entity) return null;
    const { newPerDay, reviewsPerDay } = entity;
    return { newPerDay, reviewsPerDay };
  }

  async save(
    userId: string,
    { newPerDay, reviewsPerDay }: StudySettings,
  ): Promise<void> {
    await this.repo.upsert({ userId, newPerDay, reviewsPerDay }, ['userId']);
  }
}
