import { BaseRepository } from '../../../../shared/infrastructure/database/base.repository';
import { isConstraintViolation } from '../../../../shared/infrastructure/database/constraint-violation';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-return */
import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Raw, Repository } from 'typeorm';
import { AUDIT_LOG_WRITER } from '../../../../shared/application/ports/audit-log.writer';
import type {
  AuditEntry,
  IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import type {
  IVocabularyWordRepository,
  WordSortField,
} from '../../domain/repositories/vocabulary-word.repository.interface';
import { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import { VocabularyWord } from '../../domain/aggregates/vocabulary-word.aggregate';
import { VocabularyDefinition } from '../../domain/entities/vocabulary-definition.entity';
import { VocabularyExample } from '../../domain/entities/vocabulary-example.entity';
import { WordEntity } from '../entities/word.entity';
import { DefinitionEntity } from '../entities/definition.entity';
import { ExampleEntity } from '../entities/example.entity';

import { VocabularyWordRelation } from '../../domain/entities/vocabulary-word-relation.entity';

const TERM_UNIQUE_INDEX = 'uq_words_term_lower';

@Injectable()
export class VocabularyWordRepository
  extends BaseRepository<WordEntity>
  implements IVocabularyWordRepository
{
  constructor(
    @InjectRepository(WordEntity)
    private readonly wordRepo: Repository<WordEntity>,
    private readonly dataSource: DataSource,
    @Inject(AUDIT_LOG_WRITER)
    private readonly auditLog: IAuditLogWriter,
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

  async findByTerm(term: string): Promise<VocabularyWord | null> {
    const entity = await this.wordRepo.findOne({
      where: {
        term: Raw((column) => `lower(${column}) = lower(:term)`, { term }),
      },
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

  async save(word: VocabularyWord, audit: AuditEntry): Promise<void> {
    const wordEntity = new WordEntity();
    wordEntity.id = word.id;
    wordEntity.term = word.term;
    wordEntity.phonetic = word.phonetic;
    wordEntity.phoneticUs = word.phoneticUs;
    wordEntity.phoneticUk = word.phoneticUk;
    wordEntity.audioUrl = word.audioUrl;
    wordEntity.audioUsUrl = word.audioUsUrl;
    wordEntity.audioUkUrl = word.audioUkUrl;
    wordEntity.cefrLevel = word.cefrLevel;
    wordEntity.imageUrl = word.imageUrl;
    wordEntity.sources = word.sources;

    const definitions = word.definitions.map((def) => {
      const defEntity = new DefinitionEntity();
      defEntity.id = def.id;
      defEntity.wordId = word.id;
      defEntity.partOfSpeech = def.partOfSpeech;
      defEntity.definition = def.definition;
      defEntity.orderIndex = def.orderIndex;
      defEntity.translationStatus = def.translationStatus;
      defEntity.pronunciation = def.pronunciation;
      return defEntity;
    });

    const examples = word.definitions.flatMap((def) =>
      def.examples.map((ex) => {
        const exEntity = new ExampleEntity();
        exEntity.id = ex.id;
        exEntity.definitionId = def.id;
        exEntity.sentence = ex.sentence;
        exEntity.orderIndex = ex.orderIndex;
        exEntity.translationStatus = ex.translationStatus;
        exEntity.source = ex.source;
        exEntity.sourceRef = ex.sourceRef;
        exEntity.attribution = ex.attribution;
        return exEntity;
      }),
    );

    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.save(wordEntity);
        await manager.delete(DefinitionEntity, {
          wordId: word.id,
          id: Not(In(definitions.map((def) => def.id))),
        });
        await manager.save(definitions);
        await manager.save(examples);
        await this.auditLog.write(manager, audit);
      });
    } catch (error) {
      if (isConstraintViolation(error, TERM_UNIQUE_INDEX)) {
        throw new AppException(VocabEx.WordAlreadyExists);
      }
      throw error;
    }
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
          to_tsvector('simple', coalesce(definition.definition->>'vi', '')) @@ plainto_tsquery('simple', :search)
        )`,
        { search: filter.search, searchPattern: `%${filter.search}%` },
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

  async delete(id: string, audit: AuditEntry): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const { affected } = await manager.delete(WordEntity, id);
      if (affected) await this.auditLog.write(manager, audit);
    });
  }
}
