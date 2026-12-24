import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { i18nText } from '../../../../shared/utils';
import type {
  IMaterialQueryRepository,
  MaterialFilter,
} from '../../application/ports/material-query.repository';
import {
  MaterialListResponseDto,
  MaterialResponseDto,
  MaterialSummaryResponseDto,
} from '../../application/responses/material.response.dto';
import { ActivityLogEntity } from '../entities/activity-log.entity';
import { MaterialEntity } from '../entities/material.entity';
import { TranscriptEntity } from '../entities/transcript.entity';

@Injectable()
export class MaterialQueryRepository implements IMaterialQueryRepository {
  constructor(
    @InjectRepository(MaterialEntity)
    private readonly materialRepository: Repository<MaterialEntity>,
    @InjectRepository(TranscriptEntity)
    private readonly transcriptRepository: Repository<TranscriptEntity>,
    @InjectRepository(ActivityLogEntity)
    private readonly activityLogRepository: Repository<ActivityLogEntity>,
  ) {}

  async findAll(
    userId: string,
    { type, level }: MaterialFilter,
    page: number,
    limit: number,
  ): Promise<MaterialListResponseDto> {
    const query = this.visibleMaterials()
      .orderBy('material.level', 'ASC', 'NULLS LAST')
      .addOrderBy('material.slug', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);
    if (type) query.andWhere('material.type = :type', { type });
    if (level) query.andWhere('material.level = :level', { level });

    const [materials, total] = await query.getManyAndCount();
    const summaries = await this.summarize(userId, materials);
    return new PaginatedResponseDto(summaries, total, page, limit);
  }

  async findById(
    userId: string,
    id: string,
  ): Promise<MaterialResponseDto | null> {
    const material = await this.visibleMaterials()
      .andWhere('material.id = :id', { id })
      .getOne();
    if (!material) return null;

    const [summary] = await this.summarize(userId, [material]);
    const sentences = await this.transcriptRepository.find({
      where: { materialId: id },
      order: { sequenceNumber: 'ASC' },
    });
    const { mediaUrl, translationStatus } = material;
    return {
      ...summary,
      mediaUrl,
      translationStatus,
      // The text is the answer, so it is sent only when the browser reads it.
      sentences: sentences.map((sentence) => ({
        id: sentence.id,
        sequenceNumber: sentence.sequenceNumber,
        startTime: mediaUrl === null ? null : sentence.startTime,
        endTime: mediaUrl === null ? null : sentence.endTime,
        speechText: mediaUrl === null ? i18nText(sentence.text) : null,
      })),
    };
  }

  private visibleMaterials(): SelectQueryBuilder<MaterialEntity> {
    return this.materialRepository
      .createQueryBuilder('material')
      .where('material.slug IS NOT NULL')
      .andWhere((query) => {
        const sentences = query
          .subQuery()
          .select('1')
          .from(TranscriptEntity, 'sentence')
          .where('sentence.materialId = material.id')
          .getQuery();
        return `EXISTS ${sentences}`;
      });
  }

  private async summarize(
    userId: string,
    materials: MaterialEntity[],
  ): Promise<MaterialSummaryResponseDto[]> {
    const materialId = In(materials.map(({ id }) => id));
    const counts = await this.transcriptRepository
      .createQueryBuilder('sentence')
      .select('sentence.materialId', 'materialId')
      .addSelect('count(*)::int', 'value')
      .where({ materialId })
      .groupBy('sentence.materialId')
      .getRawMany<{ materialId: string; value: number }>();
    const scores = await this.activityLogRepository
      .createQueryBuilder('log')
      .select('log.materialId', 'materialId')
      .addSelect('max(log.score)', 'value')
      .where({ userId, materialId })
      .groupBy('log.materialId')
      .getRawMany<{ materialId: string; value: number | null }>();
    const countById = new Map(counts.map((row) => [row.materialId, row.value]));
    const scoreById = new Map(scores.map((row) => [row.materialId, row.value]));

    return materials.map((material) => ({
      id: material.id,
      title: material.title,
      description: material.description,
      type: material.type,
      level: material.level,
      duration: material.duration,
      thumbnailUrl: material.thumbnailUrl,
      sentenceCount: countById.get(material.id) ?? 0,
      hasAudio: material.mediaUrl !== null,
      bestScore: scoreById.get(material.id) ?? null,
    }));
  }
}
