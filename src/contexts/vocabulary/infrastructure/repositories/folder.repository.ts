import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { IFolderRepository } from '../../domain/repositories/folder.repository.interface';
import { Folder } from '../../domain/aggregates/folder.aggregate';
import { FolderEntity } from '../entities/folder.entity';

@Injectable()
export class FolderRepository
  extends BaseRepository<FolderEntity>
  implements IFolderRepository
{
  constructor(
    @InjectRepository(FolderEntity)
    private readonly repo: Repository<FolderEntity>,
  ) {
    super(repo);
  }

  async findById(id: string): Promise<Folder | null> {
    const entity = await this.repo.findOne({ where: { id } });
    return entity ? this.toDomain(entity) : null;
  }

  async save(folder: Folder): Promise<void> {
    const entity = new FolderEntity();
    entity.id = folder.id;
    entity.name = folder.name;
    entity.description = folder.description;
    entity.authorId = folder.authorId;
    entity.category = folder.category;
    entity.isSystem = folder.isSystem;
    await this.repo.save(entity);
  }

  async update(id: string, change: (folder: Folder) => void): Promise<boolean> {
    return this.repo.manager.transaction(async (manager) => {
      const entity = await manager.findOne(FolderEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entity) return false;

      const folder = this.toDomain(entity);
      change(folder);
      entity.name = folder.name;
      entity.description = folder.description;
      entity.category = folder.category;
      await manager.save(entity);
      return true;
    });
  }

  async findByUserId(userId: string): Promise<Folder[]> {
    const entities = await this.repo.find({
      where: { authorId: userId },
      order: { createdAt: 'DESC' },
    });

    return entities.map((entity) => this.toDomain(entity));
  }

  async delete(id: string): Promise<void> {
    await this.repo.delete(id);
  }

  private toDomain(entity: FolderEntity): Folder {
    return Folder.restore(
      entity.id,
      entity.name,
      entity.description,
      entity.authorId,
      entity.category,
      entity.isSystem,
    );
  }
}
