import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-return */
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranslationStatus } from '../../../../shared/constants/enums';
import type {
  IVocabularyWordRepository,
  WordSortField,
} from '../../domain/repositories/vocabulary-word.repository.interface';
import { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import { VocabularyWord } from '../../domain/aggregates/vocabulary-word.aggregate';
import { VocabularyDefinition } from '../../domain/entities/vocabulary-definition.entity';
import { VocabularyExample } from '../../domain/entities/vocabulary-example.entity';
import { WordEntity } from '../entities/word.entity';

import { VocabularyWordRelation } from '../../domain/entities/vocabulary-word-relation.entity';

@Injectable()
export class VocabularyWordRepository
  extends BaseRepository<WordEntity>
  implements IVocabularyWordRepository
{
  constructor(
    @InjectRepository(WordEntity)
    private readonly wordRepo: Repository<WordEntity>,
  ) {
    super(wordRepo);
  }

  async findById(id: string): Promise<VocabularyWord | null> {
    const entity = await this.wordRepo.findOne({
      where: { id },
      relations: {
        definitions: { examples: true, relations: true },
        relations: true,
      },
    });
    if (!entity) return null;
    return this.toDomain(entity);
  }

  async findRandom(limit: number): Promise<VocabularyWord[]> {
    const rawResult = await this.wordRepo
      .createQueryBuilder('word')
      .select('word.id', 'id')
      .orderBy('RANDOM()')
      .limit(limit)
      .getRawMany();

    if (rawResult.length === 0) return [];

    const ids = rawResult.map((row) => row.id);

    const entities = await this.wordRepo
      .createQueryBuilder('word')
      .leftJoinAndSelect('word.definitions', 'definition')
      .leftJoinAndSelect('definition.examples', 'example')
      .leftJoinAndSelect('definition.relations', 'defRelation')
      .leftJoinAndSelect('word.relations', 'wordRelation')
      .where('word.id IN (:...ids)', { ids })
      .getMany();

    entities.sort(() => Math.random() - 0.5);

    return entities.map((entity) => this.toDomain(entity));
  }

  private toDomain(entity: WordEntity): VocabularyWord {
    const definitions =
      entity.definitions?.map((defEntity) => {
        const def = new VocabularyDefinition(
          defEntity.id,
          defEntity.partOfSpeech,
          defEntity.definition,
          defEntity.orderIndex,
          defEntity.translationStatus,
          defEntity.pronunciation,
        );
        defEntity.examples?.forEach((exEntity) => {
          def.addExample(
            new VocabularyExample(
              exEntity.id,
              exEntity.sentence,
              exEntity.orderIndex,
              exEntity.translationStatus,
              exEntity.source,
              exEntity.sourceRef,
              exEntity.attribution,
            ),
          );
        });
        defEntity.relations?.forEach((relEntity) => {
          def.addRelation(
            new VocabularyWordRelation(
              relEntity.id,
              relEntity.sourceWordId,
              relEntity.definitionId,
              relEntity.targetWordId,
              relEntity.targetTerm,
              relEntity.relationType,
              relEntity.displayOrder,
            ),
          );
        });
        return def;
      }) || [];

    const wordRelations =
      entity.relations
        ?.filter((rel) => !rel.definitionId)
        .map(
          (rel) =>
            new VocabularyWordRelation(
              rel.id,
              rel.sourceWordId,
              rel.definitionId,
              rel.targetWordId,
              rel.targetTerm,
              rel.relationType,
              rel.displayOrder,
            ),
        ) || [];

    return VocabularyWord.restore(
      entity.id,
      entity.term,
      entity.phonetic,
      entity.audioUrl,
      entity.cefrLevel,
      definitions,
      entity.imageUrl,
      entity.audioUsUrl,
      entity.audioUkUrl,
      entity.phoneticUs,
      entity.phoneticUk,
      wordRelations,
      entity.sources,
    );
  }

  async findAll(filter: {
    search?: string;
    sortBy?: WordSortField;
    sortOrder?: 'ASC' | 'DESC';
    cefrLevel?: string;
    partOfSpeech?: string;
    page: number;
    limit: number;
  }): Promise<PaginatedResult<VocabularyWord>> {
    const query = this.wordRepo
      .createQueryBuilder('word')
      .leftJoinAndSelect('word.definitions', 'definition')
      .leftJoinAndSelect('definition.examples', 'example');

    if (filter.search) {
      query.andWhere(
        `(
          word.term % :search
          OR
          word.term ILIKE :searchPattern
          OR
          to_tsvector('english', coalesce(definition.definition->>'en', '')) @@ plainto_tsquery('english', :search)
          OR
          (
            definition.translationStatus IS DISTINCT FROM :rejectedStatus
            AND to_tsvector('simple', coalesce(definition.definition->>'vi', '')) @@ plainto_tsquery('simple', :search)
          )
        )`,
        {
          search: filter.search,
          searchPattern: `%${filter.search}%`,
          rejectedStatus: TranslationStatus.AI_REJECTED,
        },
      );
    }

    if (filter.cefrLevel) {
      query.andWhere('word.cefrLevel = :cefrLevel', {
        cefrLevel: filter.cefrLevel,
      });
    }

    if (filter.partOfSpeech) {
      query.andWhere('definition.partOfSpeech = :partOfSpeech', {
        partOfSpeech: filter.partOfSpeech,
      });
    }

    const sortBy = filter.sortBy || 'createdAt';
    const sortOrder = filter.sortOrder || 'DESC';

    query.orderBy(`word.${sortBy}`, sortOrder).addOrderBy('word.id', 'ASC');

    const [entities, total] = await query
      .skip((filter.page - 1) * filter.limit)
      .take(filter.limit)
      .getManyAndCount();

    const items = entities.map((entity) => this.toDomain(entity));
    return { items, total };
  }
}
