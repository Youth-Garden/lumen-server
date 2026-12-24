import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { IUserProgressRepository } from '../../domain/repositories/user-progress.repository.interface';
import { UserProgress } from '../../domain/aggregates/user-progress.aggregate';
import { UserProgressEntity } from '../entities/user-progress.entity';

@Injectable()
export class UserProgressRepository
  extends BaseRepository<UserProgressEntity>
  implements IUserProgressRepository
{
  constructor(
    @InjectRepository(UserProgressEntity)
    private readonly repo: Repository<UserProgressEntity>,
  ) {
    super(repo);
  }

  async updateMany(
    userId: string,
    flashcardIds: string[],
    change: (progress: UserProgress) => void,
  ): Promise<void> {
    await this.repo.manager.transaction(async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`vocab_user_progress:${userId}`],
      );
      const entities = await manager.findBy(UserProgressEntity, {
        userId,
        flashcardId: In(flashcardIds),
      });
      const existing = new Map(
        entities.map((entity) => [
          entity.flashcardId,
          this.toAggregate(entity),
        ]),
      );

      const progresses = flashcardIds.map(
        (flashcardId) =>
          existing.get(flashcardId) ?? UserProgress.create(userId, flashcardId),
      );
      progresses.forEach(change);
      await manager.save(progresses.map((item) => this.toEntity(item)));
    });
  }

  private toEntity(progress: UserProgress): UserProgressEntity {
    const entity = new UserProgressEntity();
    entity.id = progress.id;
    entity.userId = progress.userId;
    entity.flashcardId = progress.flashcardId;
    entity.masteryScore = progress.masteryScore;
    entity.level = progress.level;
    entity.isWilted = progress.isWilted;
    entity.learningStep = progress.learningStep;
    entity.reviewCountAtCurrentLevel = progress.reviewCountAtCurrentLevel;
    entity.intervalDays = progress.intervalDays;
    entity.lastReviewedAt = progress.lastReviewedAt;
    entity.nextReviewAt = progress.nextReviewAt;
    return entity;
  }

  private toAggregate(entity: UserProgressEntity): UserProgress {
    return UserProgress.restore(
      entity.id,
      entity.userId,
      entity.flashcardId,
      entity.masteryScore,
      entity.level,
      entity.isWilted,
      entity.learningStep,
      entity.reviewCountAtCurrentLevel,
      entity.intervalDays,
      entity.lastReviewedAt,
      entity.nextReviewAt,
    );
  }
}
