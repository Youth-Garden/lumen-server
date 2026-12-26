import { Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { isDeepStrictEqual } from 'util';
import { AUDIT_LOG_WRITER } from '../../../../shared/application/ports/audit-log.writer';
import type {
  AuditEntry,
  IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import {
  MEDIA_LIBRARY,
  MediaKind,
} from '../../../../shared/application/ports/media-library';
import type { IMediaLibrary } from '../../../../shared/application/ports/media-library';
import { AdminEx, AppException } from '../../../../shared/domain/exceptions';
import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { isConstraintViolation } from '../../../../shared/infrastructure/database/constraint-violation';
import { RequestContext } from '../../../../shared/infrastructure/database/request-context';
import {
  type AdminWordItem,
  type AdminWordPage,
  type IAdminWordRepository,
  MissingItem,
  type SelectedWord,
  type WordChange,
  type WordChanges,
  type WordDeleteImpact,
  type WordFolder,
  type WordSelection,
} from '../../application/ports/admin-word.repository';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import type { CefrLevel } from '../../domain/types/cefr-level';
import { isCefrLevelEstimated } from '../../domain/types/word-source.type';
import type { RelatedWord, WordContent } from '../../domain/word-content';
import { DefinitionEntity } from '../entities/definition.entity';
import { ExampleEntity } from '../entities/example.entity';
import { FlashcardEntity } from '../entities/flashcard.entity';
import { MemoryStateEntity } from '../entities/memory-state.entity';
import {
  SeedExclusionEntity,
  SeedExclusionKind,
} from '../entities/seed-exclusion.entity';
import { WordEntity } from '../entities/word.entity';
import {
  WordRelationEntity,
  WordRelationType,
} from '../entities/word-relation.entity';
import {
  filterAdminWords,
  MISSING_CONDITIONS,
  TRANSLATION_STATUS,
} from './admin-word-filter';
import { toWordContent } from './word-content.mapper';

const TERM_UNIQUE_INDEX = 'uq_words_term_lower';
const MAX_SELECTED_WORDS = 6000;

const SORT_COLUMNS = {
  term: 'LOWER(word.term)',
  cefrLevel: 'word.cefrLevel',
  frequencyRank: 'word.frequencyRank',
  updatedAt: 'word.updatedAt',
} as const;

const RELATION_LISTS = [
  [WordRelationType.SYNONYM, 'synonyms'],
  [WordRelationType.ANTONYM, 'antonyms'],
] as const;

const toKey = (term: string) => term.toLowerCase();

type ItemRow = Omit<
  AdminWordItem,
  'partOfSpeech' | 'meaning' | 'isCefrEstimated'
> &
  Pick<WordEntity, 'sources'>;

@Injectable()
export class AdminWordRepository implements IAdminWordRepository {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(AUDIT_LOG_WRITER) private readonly auditLog: IAuditLogWriter,
    @Inject(MEDIA_LIBRARY) private readonly mediaLibrary: IMediaLibrary,
  ) {}

  async findPage({
    sort,
    page,
    limit,
    ...filter
  }: AdminWordPage): Promise<PaginatedResult<AdminWordItem>> {
    const query = filterAdminWords(
      this.dataSource.createQueryBuilder(WordEntity, 'word'),
      filter,
    );
    const total = await query.clone().getCount();
    const field = sort.replace('-', '') as keyof typeof SORT_COLUMNS;
    query
      .select('word.id', 'id')
      .addSelect(TRANSLATION_STATUS, 'translationStatus')
      .addSelect(
        `array_remove(ARRAY[${Object.values(MissingItem)
          .map(
            (item) =>
              `CASE WHEN ${MISSING_CONDITIONS[item]} THEN '${item}' END`,
          )
          .join(', ')}], NULL)`,
        'missing',
      )
      .orderBy(
        SORT_COLUMNS[field],
        sort.startsWith('-') ? 'DESC' : 'ASC',
        'NULLS LAST',
      )
      .addOrderBy('word.id', 'ASC')
      .offset((page - 1) * limit)
      .limit(limit);
    for (const column of [
      'term',
      'phoneticUs',
      'phoneticUk',
      'cefrLevel',
      'sources',
      'updatedAt',
      'version',
    ]) {
      query.addSelect(`word.${column}`, column);
    }
    const rows = await query.getRawMany<ItemRow>();
    const meanings = await this.findFirstDefinitions(rows.map(({ id }) => id));

    const items = rows.map(({ sources, ...row }) => ({
      ...row,
      isCefrEstimated: isCefrLevelEstimated(sources),
      partOfSpeech: meanings.get(row.id)?.partOfSpeech ?? null,
      meaning: meanings.get(row.id)?.definition ?? null,
    }));
    return { items, total };
  }

  findById(id: string): Promise<WordContent | null> {
    return findWord(this.dataSource.manager, id);
  }

  exists(id: string): Promise<boolean> {
    return this.dataSource.getRepository(WordEntity).existsBy({ id });
  }

  findSystemFolders(wordId: string): Promise<WordFolder[]> {
    return this.dataSource
      .createQueryBuilder(FlashcardEntity, 'card')
      .innerJoin('card.folder', 'folder')
      .leftJoin('card.topic', 'topic')
      .select('folder.id', 'id')
      .addSelect('folder.name', 'name')
      .addSelect('topic.id', 'topicId')
      .addSelect('topic.name', 'topicName')
      .where('card.wordId = :wordId', { wordId })
      .andWhere('folder.isSystem = true')
      .orderBy('folder.createdAt', 'ASC')
      .addOrderBy('folder.id', 'ASC')
      .getRawMany<WordFolder>();
  }

  async findImpact(wordIds: string[]): Promise<WordDeleteImpact> {
    if (wordIds.length === 0) {
      return { folders: 0, privateFolders: 0, learners: 0 };
    }
    const [folderCounts, learners] = await Promise.all([
      this.dataSource
        .createQueryBuilder(FlashcardEntity, 'card')
        .innerJoin('card.folder', 'folder')
        .select(
          'COUNT(DISTINCT CASE WHEN folder.isSystem = true OR folder.category IS NOT NULL THEN folder.id END)::int',
          'folders',
        )
        .addSelect(
          'COUNT(DISTINCT CASE WHEN folder.isSystem = false AND folder.category IS NULL THEN folder.id END)::int',
          'privateFolders',
        )
        .where('card.wordId = ANY(:wordIds)', { wordIds })
        .getRawOne<{ folders: number; privateFolders: number }>(),
      countLearnersByWordIds(this.dataSource.manager, wordIds),
    ]);
    return {
      folders: folderCounts?.folders ?? 0,
      privateFolders: folderCounts?.privateFolders ?? 0,
      learners,
    };
  }

  async change<T>(work: (changes: WordChanges) => Promise<T>): Promise<T> {
    try {
      return await this.dataSource.transaction((manager) =>
        work(
          new TransactionalWordChanges(
            manager,
            this.auditLog,
            this.mediaLibrary,
          ),
        ),
      );
    } catch (error) {
      if (isConstraintViolation(error, TERM_UNIQUE_INDEX)) {
        throw new AppException(VocabEx.WordAlreadyExists);
      }
      throw error;
    }
  }

  private async findFirstDefinitions(wordIds: string[]) {
    if (wordIds.length === 0) return new Map<string, never>();
    const rows = await this.dataSource
      .createQueryBuilder(DefinitionEntity, 'definition')
      .distinctOn(['definition.wordId'])
      .select('definition.wordId', 'wordId')
      .addSelect('definition.partOfSpeech', 'partOfSpeech')
      .addSelect('definition.definition', 'definition')
      .where('definition.wordId IN (:...wordIds)', { wordIds })
      .orderBy('definition.wordId')
      .addOrderBy('definition.orderIndex', 'ASC')
      .addOrderBy('definition.id', 'ASC')
      .getRawMany<{
        wordId: string;
        partOfSpeech: string;
        definition: I18nString;
      }>();
    return new Map(rows.map((row) => [row.wordId, row]));
  }
}

async function findWord(
  manager: EntityManager,
  id: string,
): Promise<WordContent | null> {
  const word = await manager.findOne(WordEntity, {
    where: { id },
    relations: { definitions: { examples: true, relations: true } },
  });
  return word && toWordContent(word);
}

async function countLearnersByWordIds(
  manager: EntityManager,
  wordIds: string[],
): Promise<number> {
  if (wordIds.length === 0) return 0;
  const row = await manager
    .createQueryBuilder(MemoryStateEntity, 'state')
    .select('COUNT(DISTINCT state.userId)::int', 'learners')
    .where('state.wordId = ANY(:wordIds)', { wordIds })
    .getRawOne<{ learners: number }>();
  return row?.learners ?? 0;
}

class TransactionalWordChanges implements WordChanges {
  constructor(
    private readonly manager: EntityManager,
    private readonly auditLog: IAuditLogWriter,
    private readonly mediaLibrary: IMediaLibrary,
  ) {}

  async findById(id: string): Promise<WordContent | null> {
    const isLocked = await this.manager.findOne(WordEntity, {
      select: { id: true },
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    return isLocked && findWord(this.manager, id);
  }

  async findByIds(ids: string[]): Promise<WordContent[]> {
    if (ids.length === 0) return [];
    const locked = await this.manager
      .createQueryBuilder(WordEntity, 'word')
      .select('word.id', 'id')
      .where('word.id = ANY(:ids)', { ids })
      .orderBy('word.id', 'ASC')
      .setLock('pessimistic_write', undefined, ['word'])
      .getRawMany<{ id: string }>();
    if (locked.length === 0) return [];
    const words = await this.manager.find(WordEntity, {
      where: { id: In(locked.map(({ id }) => id)) },
      relations: { definitions: { examples: true, relations: true } },
    });
    const byId = new Map(words.map((word) => [word.id, toWordContent(word)]));
    return locked
      .map(({ id }) => byId.get(id))
      .filter((word): word is WordContent => Boolean(word));
  }

  countLearners(wordIds: string[]): Promise<number> {
    return countLearnersByWordIds(this.manager, wordIds);
  }

  async findByTerms(terms: string[]): Promise<RelatedWord[]> {
    if (terms.length === 0) return [];
    return this.manager
      .createQueryBuilder(WordEntity, 'word')
      .select('word.id', 'id')
      .addSelect('word.term', 'term')
      .where('LOWER(word.term) IN (:...keys)', { keys: terms.map(toKey) })
      .getRawMany<RelatedWord>();
  }

  async requireMedia(images: string[], audio: string[]): Promise<void> {
    await this.mediaLibrary.requireAssets(
      this.manager,
      MediaKind.IMAGE,
      images,
    );
    await this.mediaLibrary.requireAssets(this.manager, MediaKind.AUDIO, audio);
  }

  async select(selection: WordSelection): Promise<SelectedWord[]> {
    const query = this.manager.createQueryBuilder(WordEntity, 'word');
    if ('ids' in selection) {
      query.where('word.id = ANY(:ids)', { ids: selection.ids });
    } else {
      filterAdminWords(query, selection.filter);
    }
    const words = await query
      .select('word.id', 'id')
      .addSelect('word.term', 'term')
      .addSelect('word.cefrLevel', 'cefrLevel')
      .orderBy('word.id', 'ASC')
      .limit(MAX_SELECTED_WORDS + 1)
      .setLock('pessimistic_write', undefined, ['word'])
      .getRawMany<SelectedWord>();

    if (words.length > MAX_SELECTED_WORDS) {
      throw new AppException(AdminEx.SelectionTooLarge);
    }
    const expectedTotal =
      'ids' in selection ? selection.ids.length : selection.expectedTotal;
    if (words.length !== expectedTotal) {
      throw new AppException(AdminEx.SelectionChanged);
    }
    return words;
  }

  async save({
    before,
    after,
    closesContent,
    audit,
  }: WordChange): Promise<void> {
    const { definitions, ...word } = after;
    await this.manager.save(WordEntity, word);
    await this.removeMissing(before, after);
    await this.manager.save(
      DefinitionEntity,
      definitions.map((definition, orderIndex) => ({
        id: definition.id,
        wordId: after.id,
        partOfSpeech: definition.partOfSpeech,
        definition: definition.definition,
        source: definition.source,
        sourceRef: definition.sourceRef,
        translationSource: definition.translationSource,
        translationStatus: definition.translationStatus,
        reviewReason: definition.reviewReason,
        pronunciation: definition.pronunciation,
        orderIndex,
      })),
    );
    await this.manager.save(
      ExampleEntity,
      definitions.flatMap(({ id: definitionId, examples }) =>
        examples.map((example, orderIndex) => ({
          ...example,
          definitionId,
          orderIndex,
        })),
      ),
    );
    await this.saveRelations(before, after);
    await this.saveExclusions(before, after, closesContent);
    await this.auditLog.write(this.manager, audit);
  }

  async setLevel(
    wordIds: string[],
    level: CefrLevel | null,
    audit: AuditEntry[],
  ): Promise<void> {
    if (wordIds.length === 0) return;
    await this.manager
      .createQueryBuilder()
      .update(WordEntity)
      .set({
        cefrLevel: level,
        sources: () => `sources - 'cefrLevel'`,
        version: () => 'version + 1',
        updatedBy: RequestContext.getUserId(),
      })
      .where('id = ANY(:wordIds)', { wordIds })
      .execute();
    await this.auditLog.write(this.manager, ...audit);
  }

  async deleteMany(words: WordContent[], audit: AuditEntry[]): Promise<void> {
    if (words.length === 0) return;
    await this.manager.delete(WordEntity, {
      id: In(words.map(({ id }) => id)),
    });
    await this.manager
      .createQueryBuilder()
      .insert()
      .into(SeedExclusionEntity)
      .values(
        words.map(({ term }) => ({
          kind: SeedExclusionKind.WORD,
          key: toKey(term),
        })),
      )
      .orIgnore()
      .execute();
    await this.auditLog.write(this.manager, ...audit);
  }

  private async removeMissing(
    before: WordContent | null,
    after: WordContent,
  ): Promise<void> {
    if (!before) return;
    const listExamples = (word: WordContent) =>
      word.definitions.flatMap(({ examples }) => examples);
    const removed = (old: { id: string }[], kept: { id: string }[]) =>
      old
        .map(({ id }) => id)
        .filter((id) => !kept.some((item) => item.id === id));

    const definitionIds = removed(before.definitions, after.definitions);
    const exampleIds = removed(listExamples(before), listExamples(after));
    if (exampleIds.length > 0) {
      await this.manager.delete(ExampleEntity, { id: In(exampleIds) });
    }
    if (definitionIds.length > 0) {
      await this.manager.delete(DefinitionEntity, { id: In(definitionIds) });
    }
  }

  private async saveRelations(
    before: WordContent | null,
    after: WordContent,
  ): Promise<void> {
    const changed = after.definitions.flatMap((definition) => {
      const current = before?.definitions.find(
        ({ id }) => id === definition.id,
      );
      return RELATION_LISTS.filter(
        ([, list]) =>
          !isDeepStrictEqual(current?.[list] ?? [], definition[list]),
      ).map(([relationType, list]) => ({
        definitionId: definition.id,
        relationType,
        words: definition[list],
      }));
    });
    if (changed.length === 0) return;

    await this.manager.delete(
      WordRelationEntity,
      changed.map(({ definitionId, relationType }) => ({
        definitionId,
        relationType,
      })),
    );
    await this.manager.insert(
      WordRelationEntity,
      changed.flatMap(({ definitionId, relationType, words }) =>
        words.map(({ id, term }, displayOrder) => ({
          sourceWordId: after.id,
          definitionId,
          relationType,
          targetWordId: id,
          targetTerm: term,
          displayOrder,
        })),
      ),
    );
  }

  private async saveExclusions(
    before: WordContent | null,
    after: WordContent,
    closesContent: boolean,
  ): Promise<void> {
    if (before && toKey(before.term) !== toKey(after.term)) {
      await this.exclude(SeedExclusionKind.WORD, before.term);
    }
    await this.manager.delete(SeedExclusionEntity, {
      kind: SeedExclusionKind.WORD,
      key: toKey(after.term),
    });
    if (closesContent) {
      await this.exclude(SeedExclusionKind.CONTENT, after.term);
    }
  }

  private async exclude(kind: SeedExclusionKind, term: string): Promise<void> {
    await this.manager
      .createQueryBuilder()
      .insert()
      .into(SeedExclusionEntity)
      .values({ kind, key: toKey(term) })
      .orIgnore()
      .execute();
  }
}
