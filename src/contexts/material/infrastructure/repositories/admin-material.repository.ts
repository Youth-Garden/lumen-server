import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  AUDIT_LOG_WRITER,
  AuditTargetType,
  type IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import {
  Permission,
  TranslationStatus,
} from '../../../../shared/constants/enums';
import { AdminEx, AppException } from '../../../../shared/domain/exceptions';
import {
  Locale,
  type I18nString,
} from '../../../../shared/domain/types/translation.type';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { SortOrder } from '../../../../shared/presentation/dtos/pagination.dto';
import { i18nText } from '../../../../shared/utils';
import { AdminMaterialSort } from '../../application/dtos/admin-material.dto';
import type {
  AdminMaterialFilter,
  IAdminMaterialRepository,
  UpdateAdminMaterialInput,
} from '../../application/ports/admin-material.repository';
import {
  AdminMaterialDetailResponseDto,
  AdminMaterialListResponseDto,
  AdminMaterialSummaryResponseDto,
} from '../../application/responses/admin-material.response.dto';
import { MaterialEx } from '../../domain/exceptions/material.exception';
import { MaterialEntity } from '../entities/material.entity';
import { TranscriptEntity } from '../entities/transcript.entity';

function normalizeI18nPatch(
  current: I18nString | null,
  patch: I18nString,
): I18nString {
  const merged: I18nString = { ...(current ?? {}) };
  for (const locale of [Locale.EN, Locale.VI]) {
    const value = patch[locale];
    if (value !== undefined) {
      merged[locale] = value;
    }
  }
  return merged;
}

@Injectable()
export class AdminMaterialRepository implements IAdminMaterialRepository {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(MaterialEntity)
    private readonly materialRepository: Repository<MaterialEntity>,
    @InjectRepository(TranscriptEntity)
    private readonly transcriptRepository: Repository<TranscriptEntity>,
    @Inject(AUDIT_LOG_WRITER)
    private readonly auditLogWriter: IAuditLogWriter,
  ) {}

  async findAll(
    filter: AdminMaterialFilter,
    page: number,
    limit: number,
  ): Promise<AdminMaterialListResponseDto> {
    const query = this.materialRepository
      .createQueryBuilder('material')
      .where('material.slug IS NOT NULL');

    if (filter.search) {
      query.andWhere(
        `(material.title->>'en' ILIKE :search OR material.title->>'vi' ILIKE :search OR material.slug ILIKE :search)`,
        { search: `%${filter.search}%` },
      );
    }
    if (filter.level && filter.level.length > 0) {
      query.andWhere('material.level IN (:...levels)', {
        levels: filter.level,
      });
    }
    if (filter.status && filter.status.length > 0) {
      query.andWhere('material.translationStatus IN (:...statuses)', {
        statuses: filter.status,
      });
    }

    const order = filter.sortOrder ?? SortOrder.DESC;
    switch (filter.sort) {
      case AdminMaterialSort.TITLE:
        query.orderBy(`material.title->>'en'`, order, 'NULLS LAST');
        break;
      case AdminMaterialSort.LEVEL:
        query.orderBy('material.level', order, 'NULLS LAST');
        break;
      case AdminMaterialSort.UPDATED_AT:
      default:
        query.orderBy('material.updatedAt', order);
        break;
    }
    query.addOrderBy('material.slug', 'ASC');

    const [materials, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const summaries = await this.toSummaries(materials);
    return new PaginatedResponseDto(summaries, total, page, limit);
  }

  async findById(id: string): Promise<AdminMaterialDetailResponseDto | null> {
    const material = await this.materialRepository.findOne({
      where: { id },
    });
    if (!material || material.slug === null) return null;

    const sentences = await this.transcriptRepository.find({
      where: { materialId: id },
      order: { sequenceNumber: 'ASC' },
    });

    return {
      id: material.id,
      slug: material.slug,
      title: material.title,
      description: material.description,
      type: material.type,
      level: material.level,
      duration: material.duration,
      sentenceCount: sentences.length,
      hasAudio: material.mediaUrl !== null,
      translationStatus: material.translationStatus,
      version: material.version,
      updatedAt: material.updatedAt,
      mediaUrl: material.mediaUrl,
      sources: material.sources,
      sentences: sentences.map((sentence) => ({
        id: sentence.id,
        sequenceNumber: sentence.sequenceNumber,
        text: sentence.text,
        startTime: sentence.startTime,
        endTime: sentence.endTime,
      })),
    };
  }

  async update(input: UpdateAdminMaterialInput): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const materialRepo = manager.getRepository(MaterialEntity);
      const transcriptRepo = manager.getRepository(TranscriptEntity);

      const material = await materialRepo
        .createQueryBuilder('material')
        .setLock('pessimistic_write')
        .where('material.id = :id', { id: input.materialId })
        .andWhere('material.slug IS NOT NULL')
        .getOne();

      if (!material) throw new AppException(MaterialEx.MaterialNotFound);
      if (material.version !== input.version) {
        throw new AppException(AdminEx.VersionConflict);
      }

      const beforeSentences = new Map<string, string | undefined>();
      const afterSentences = new Map<string, string>();

      if (input.sentences && input.sentences.length > 0) {
        const ids = input.sentences.map(({ id }) => id);
        const existing = await transcriptRepo.find({
          where: { materialId: material.id, id: In(ids) },
        });
        const byId = new Map(existing.map((row) => [row.id, row]));

        for (const patch of input.sentences) {
          const row = byId.get(patch.id);
          if (!row) throw new AppException(MaterialEx.TranscriptNotFound);
          beforeSentences.set(row.id, row.text[Locale.VI]);
          afterSentences.set(row.id, patch.vi);
          // Only Vietnamese translation may change; English transcript and timing stay intact (AC-311).
          row.text = { ...row.text, [Locale.VI]: patch.vi };
          row.updatedBy = input.callerId;
        }
        await transcriptRepo.save(existing);
      }

      const beforeSnapshot = {
        title: material.title,
        description: material.description,
        translationStatus: material.translationStatus,
        ...(beforeSentences.size > 0 && {
          sentences: Object.fromEntries(beforeSentences),
        }),
      };

      if (input.title !== undefined) {
        material.title = normalizeI18nPatch(material.title, input.title);
      }
      if (input.description !== undefined) {
        material.description =
          input.description === null
            ? null
            : normalizeI18nPatch(material.description, input.description);
      }
      if (input.approve === true) {
        material.translationStatus = TranslationStatus.HUMAN_REVIEWED;
      }

      const nextVersion = material.version + 1;
      material.version = nextVersion;
      material.updatedBy = input.callerId;
      material.updatedAt = new Date();
      await materialRepo.save(material);

      const afterSnapshot = {
        title: material.title,
        description: material.description,
        translationStatus: material.translationStatus,
        ...(afterSentences.size > 0 && {
          sentences: Object.fromEntries(afterSentences),
        }),
      };

      await this.auditLogWriter.write(manager, {
        action: Permission.MATERIAL_UPDATE,
        targetType: AuditTargetType.MATERIAL,
        targetId: material.id,
        targetLabel:
          i18nText(material.title, Locale.EN) || material.slug || undefined,
        before: beforeSnapshot,
        after: afterSnapshot,
      });

      return nextVersion;
    });
  }

  private async toSummaries(
    materials: MaterialEntity[],
  ): Promise<AdminMaterialSummaryResponseDto[]> {
    if (materials.length === 0) return [];
    const counts = await this.transcriptRepository
      .createQueryBuilder('sentence')
      .select('sentence.materialId', 'materialId')
      .addSelect('count(*)::int', 'value')
      .where({ materialId: In(materials.map(({ id }) => id)) })
      .groupBy('sentence.materialId')
      .getRawMany<{ materialId: string; value: number }>();
    const countById = new Map(counts.map((row) => [row.materialId, row.value]));

    return materials.map((material) => ({
      id: material.id,
      slug: material.slug,
      title: material.title,
      description: material.description,
      type: material.type,
      level: material.level,
      duration: material.duration,
      sentenceCount: countById.get(material.id) ?? 0,
      hasAudio: material.mediaUrl !== null,
      translationStatus: material.translationStatus,
      version: material.version,
      updatedAt: material.updatedAt,
    }));
  }
}
