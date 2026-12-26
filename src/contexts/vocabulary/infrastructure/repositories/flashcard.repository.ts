import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import { isConstraintViolation } from '../../../../shared/infrastructure/database/constraint-violation';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import type { IFlashcardRepository } from '../../domain/repositories/flashcard.repository.interface';
import { Flashcard } from '../../domain/aggregates/flashcard.aggregate';
import { visibleFolderCondition } from './folder-visibility';
import { FlashcardEntity } from '../entities/flashcard.entity';

const FOLDER_WORD_UNIQUE_INDEX = 'idx_flashcards_folder_word';
const FOLDER_FOREIGN_KEY = 'FK_5d123929907ba4af15016bf2d4b';

@Injectable()
export class FlashcardRepository
  extends BaseRepository<FlashcardEntity>
  implements IFlashcardRepository
{
  constructor(
    @InjectRepository(FlashcardEntity)
    private readonly repo: Repository<FlashcardEntity>,
  ) {
    super(repo);
  }

  async findById(id: string): Promise<Flashcard | null> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) return null;
    return Flashcard.restore(entity.id, entity.folderId, entity.wordId);
  }

  async findVisibleByIds(
    ids: string[],
    userId: string,
  ): Promise<Map<string, Flashcard>> {
    const entities = await this.repo
      .createQueryBuilder('flashcard')
      .innerJoin('flashcard.folder', 'folder')
      .where({ id: In(ids) })
      .andWhere(visibleFolderCondition('folder'), { userId })
      .getMany();
    const result = new Map<string, Flashcard>();
    for (const entity of entities) {
      result.set(
        entity.id,
        Flashcard.restore(entity.id, entity.folderId, entity.wordId),
      );
    }
    return result;
  }

  async findByFolderAndWord(
    folderId: string,
    wordId: string,
  ): Promise<Flashcard | null> {
    const entity = await this.repo.findOne({
      where: { folderId, wordId },
    });
    if (!entity) return null;
    return Flashcard.restore(entity.id, entity.folderId, entity.wordId);
  }

  async save(flashcard: Flashcard): Promise<void> {
    const entity = new FlashcardEntity();
    entity.id = flashcard.id;
    entity.folderId = flashcard.folderId;
    entity.wordId = flashcard.wordId;
    try {
      await this.repo.save(entity);
    } catch (error) {
      if (isConstraintViolation(error, FOLDER_WORD_UNIQUE_INDEX)) {
        throw new AppException(VocabEx.FlashcardAlreadyExists);
      }
      if (isConstraintViolation(error, FOLDER_FOREIGN_KEY)) {
        throw new AppException(VocabEx.FolderNotFound);
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    await this.repo.delete(id);
  }
}
