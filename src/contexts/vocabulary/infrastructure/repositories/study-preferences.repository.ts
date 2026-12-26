import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppException } from '../../../../shared/domain/exceptions';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import {
  type CompleteOnboardingInput,
  type IStudyPreferencesRepository,
  type StudyPreferencesRecord,
  type StudySuggestionItem,
} from '../../application/ports/study-preferences.repository';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { DEFAULT_STUDY_SETTINGS } from '../../domain/memory/study-settings';
import {
  getMatchingSuggestionLevels,
  MAX_SUGGESTIONS,
} from '../../domain/study-preferences';
import type { CefrLevel } from '../../domain/types/cefr-level';
import { FolderEntity } from '../entities/folder.entity';
import { StudySettingsEntity } from '../entities/study-settings.entity';
import { visibleFolderCondition } from './folder-visibility';

@Injectable()
export class StudyPreferencesRepository implements IStudyPreferencesRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findByUserId(userId: string): Promise<StudyPreferencesRecord> {
    const entity = await this.dataSource
      .getRepository(StudySettingsEntity)
      .findOneBy({ userId });
    if (!entity) {
      return { level: null, currentFolderId: null, isOnboarded: false };
    }

    let currentFolderId = entity.currentFolderId;
    if (currentFolderId) {
      const visible = await this.isFolderVisible(userId, currentFolderId);
      if (!visible) currentFolderId = null;
    }

    return {
      level: entity.level,
      currentFolderId,
      isOnboarded: entity.onboardedAt !== null,
    };
  }

  async savePreferences(
    userId: string,
    level: CefrLevel | null,
    currentFolderId: string | null,
  ): Promise<{ level: CefrLevel | null; currentFolderId: string | null }> {
    if (currentFolderId) {
      const visible = await this.isFolderVisible(userId, currentFolderId);
      if (!visible) throw new AppException(VocabEx.FolderNotFound);
    }

    await this.dataSource.query(
      `INSERT INTO "vocab_study_settings" ("userId", "newPerDay", "reviewsPerDay", "level", "currentFolderId")
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT ("userId") DO UPDATE
         SET "level" = EXCLUDED."level",
             "currentFolderId" = EXCLUDED."currentFolderId"`,
      [
        userId,
        DEFAULT_STUDY_SETTINGS.newPerDay,
        DEFAULT_STUDY_SETTINGS.reviewsPerDay,
        level,
        currentFolderId,
      ],
    );

    return { level, currentFolderId };
  }

  async findSuggestions(level?: CefrLevel): Promise<StudySuggestionItem[]> {
    const query = this.dataSource
      .createQueryBuilder(FolderEntity, 'folder')
      .innerJoin('folder.flashcards', 'card')
      .innerJoin('card.word', 'word')
      .where('folder.isSystem = true')
      .select('folder.id', 'folderId')
      .addSelect('folder.name', 'name')
      .addSelect('folder.description', 'description')
      .addSelect('folder.imageUrl', 'imageUrl')
      .addSelect('COUNT(DISTINCT card.wordId)::int', 'wordCount')
      .groupBy('folder.id')
      .having('COUNT(DISTINCT card.wordId) > 0');

    if (level) {
      const matchingLevels = getMatchingSuggestionLevels(level);
      query
        .addSelect(
          `COUNT(DISTINCT CASE WHEN word.cefrLevel IN (:...matchingLevels) THEN card.wordId END)::int`,
          'wordsAtLevel',
        )
        .setParameter('matchingLevels', matchingLevels)
        .orderBy(
          `COUNT(DISTINCT CASE WHEN word.cefrLevel IN (:...matchingLevels) THEN card.wordId END)::float / COUNT(DISTINCT card.wordId)`,
          'DESC',
        )
        .addOrderBy("LOWER(COALESCE(folder.name->>'en', ''))", 'ASC')
        .addOrderBy('folder.id', 'ASC');
    } else {
      query
        .addSelect('0::int', 'wordsAtLevel')
        .orderBy('AVG(word.frequencyRank)', 'ASC', 'NULLS LAST')
        .addOrderBy("LOWER(COALESCE(folder.name->>'en', ''))", 'ASC')
        .addOrderBy('folder.id', 'ASC');
    }

    const rows = await query.limit(MAX_SUGGESTIONS).getRawMany<{
      folderId: string;
      name: I18nString;
      description: I18nString | null;
      imageUrl: string | null;
      wordCount: number;
      wordsAtLevel: number;
    }>();

    return rows.map((row) => ({
      ...row,
      wordCount: Number(row.wordCount),
      wordsAtLevel: Number(row.wordsAtLevel),
    }));
  }

  async completeOnboarding({
    userId,
    level,
    folderId,
    newPerDay,
    reviewsPerDay,
    dailyGoalMinutes,
  }: CompleteOnboardingInput): Promise<void> {
    if (folderId) {
      const visible = await this.isFolderVisible(userId, folderId);
      if (!visible) throw new AppException(VocabEx.FolderNotFound);
    }

    await this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(StudySettingsEntity, {
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (existing?.onboardedAt) return;

      await manager.query(
        `INSERT INTO "vocab_study_settings" ("userId", "newPerDay", "reviewsPerDay", "level", "currentFolderId", "onboardedAt")
         VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT ("userId") DO UPDATE
           SET "newPerDay" = EXCLUDED."newPerDay",
               "reviewsPerDay" = EXCLUDED."reviewsPerDay",
               "level" = EXCLUDED."level",
               "currentFolderId" = EXCLUDED."currentFolderId",
               "onboardedAt" = now()`,
        [userId, newPerDay, reviewsPerDay, level, folderId],
      );

      await manager.query(
        `INSERT INTO "learning_profiles" ("userId", "dailyGoalMinutes")
         VALUES ($1, $2)
         ON CONFLICT ("userId") DO UPDATE
           SET "dailyGoalMinutes" = EXCLUDED."dailyGoalMinutes"`,
        [userId, dailyGoalMinutes],
      );
    });
  }

  private async isFolderVisible(
    userId: string,
    folderId: string,
  ): Promise<boolean> {
    const row = await this.dataSource
      .createQueryBuilder(FolderEntity, 'folder')
      .select('1', 'ok')
      .where('folder.id = :folderId', { folderId })
      .andWhere(visibleFolderCondition('folder'), { userId })
      .getRawOne<{ ok: number }>();
    return Boolean(row);
  }
}
