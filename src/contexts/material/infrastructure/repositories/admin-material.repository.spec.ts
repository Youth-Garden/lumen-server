import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  AuditTargetType,
  type IAuditLogWriter,
} from '../../../../shared/application/ports/audit-log.writer';
import {
  Permission,
  TranslationStatus,
} from '../../../../shared/constants/enums';
import { AdminEx, AppException } from '../../../../shared/domain/exceptions';
import { Locale } from '../../../../shared/domain/types/translation.type';
import { MaterialLevel, MaterialType } from '../../domain/enums/material.enum';
import { MaterialEx } from '../../domain/exceptions/material.exception';
import { MaterialEntity } from '../entities/material.entity';
import { TranscriptEntity } from '../entities/transcript.entity';
import { AdminMaterialRepository } from './admin-material.repository';

describe('AdminMaterialRepository (ADM-BE-07)', () => {
  const createFixture = (
    material: MaterialEntity | null,
    transcripts: TranscriptEntity[] = [],
  ) => {
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(material),
    };
    const materialRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      save: jest.fn((entity: MaterialEntity) => Promise.resolve(entity)),
    };
    const transcriptRepo = {
      find: jest.fn().mockResolvedValue(transcripts),
      save: jest.fn((rows: TranscriptEntity[]) => Promise.resolve(rows)),
    };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === MaterialEntity ? materialRepo : transcriptRepo,
      ),
    } as unknown as EntityManager;
    const dataSource = {
      transaction: jest.fn(
        <T>(callback: (txManager: EntityManager) => Promise<T>) =>
          callback(manager),
      ),
    } as unknown as DataSource;
    const writeAudit = jest.fn().mockResolvedValue(undefined);
    const auditLogWriter: IAuditLogWriter = {
      write: writeAudit,
    };
    const repository = new AdminMaterialRepository(
      dataSource,
      {} as Repository<MaterialEntity>,
      {} as Repository<TranscriptEntity>,
      auditLogWriter,
    );

    return { repository, materialRepo, transcriptRepo, writeAudit };
  };

  const makeMaterial = (
    overrides: Partial<MaterialEntity> = {},
  ): MaterialEntity =>
    Object.assign(new MaterialEntity(), {
      id: 'mat-1',
      slug: 'airport-checkin',
      title: { [Locale.EN]: 'At the Airport', [Locale.VI]: 'Ở sân bay' },
      description: { [Locale.EN]: 'Short dialogue', [Locale.VI]: 'Hội thoại' },
      type: MaterialType.AUDIO,
      level: MaterialLevel.A1,
      mediaUrl: '/audio/dictation/airport.mp3',
      duration: 45,
      translationStatus: TranslationStatus.AI_UNREVIEWED,
      version: 1,
      updatedBy: null,
      updatedAt: new Date('2026-09-01T00:00:00Z'),
      ...overrides,
    });

  const makeTranscript = (
    overrides: Partial<TranscriptEntity> = {},
  ): TranscriptEntity =>
    Object.assign(new TranscriptEntity(), {
      id: 'tr-1',
      materialId: 'mat-1',
      sequenceNumber: 1,
      text: { [Locale.EN]: 'Good morning.', [Locale.VI]: 'Chào buổi sáng.' },
      startTime: 0,
      endTime: 2.5,
      updatedBy: null,
      ...overrides,
    });

  it('should update only Vietnamese sentence translation without changing English transcript, audio, or status (AC-311, AC-312)', async () => {
    const material = makeMaterial();
    const transcript = makeTranscript();
    const { repository, writeAudit } = createFixture(material, [transcript]);

    const nextVersion = await repository.update({
      callerId: 'admin-1',
      materialId: material.id,
      version: 1,
      sentences: [{ id: 'tr-1', vi: 'Xin chào buổi sáng.' }],
    });

    expect(nextVersion).toBe(2);
    expect(transcript.text).toEqual({
      [Locale.EN]: 'Good morning.',
      [Locale.VI]: 'Xin chào buổi sáng.',
    });
    expect(transcript.startTime).toBe(0);
    expect(transcript.endTime).toBe(2.5);
    expect(material.mediaUrl).toBe('/audio/dictation/airport.mp3');
    expect(material.translationStatus).toBe(TranslationStatus.AI_UNREVIEWED);
    expect(material.updatedBy).toBe('admin-1');
    expect(material.version).toBe(2);
    expect(writeAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: Permission.MATERIAL_UPDATE,
        targetType: AuditTargetType.MATERIAL,
        targetId: 'mat-1',
      }),
    );
  });

  it('should set translationStatus to HUMAN_REVIEWED when approve is true (AC-312)', async () => {
    const material = makeMaterial();
    const { repository } = createFixture(material);

    const nextVersion = await repository.update({
      callerId: 'admin-1',
      materialId: material.id,
      version: 1,
      title: { [Locale.VI]: 'Tại sân bay' },
      approve: true,
    });

    expect(nextVersion).toBe(2);
    expect(material.title).toEqual({
      [Locale.EN]: 'At the Airport',
      [Locale.VI]: 'Tại sân bay',
    });
    expect(material.translationStatus).toBe(TranslationStatus.HUMAN_REVIEWED);
    expect(material.updatedBy).toBe('admin-1');
  });

  it('should throw 409 ADMIN_VERSION_CONFLICT when version mismatches', async () => {
    const material = makeMaterial({ version: 3 });
    const { repository, materialRepo } = createFixture(material);

    await expect(
      repository.update({
        callerId: 'admin-1',
        materialId: material.id,
        version: 2,
        approve: true,
      }),
    ).rejects.toMatchObject({
      code: AdminEx.VersionConflict.code,
      httpStatus: 409,
    });
    expect(materialRepo.save).not.toHaveBeenCalled();
  });

  it('should throw 404 MATERIAL_NOT_FOUND when material does not exist', async () => {
    const { repository } = createFixture(null);

    await expect(
      repository.update({
        callerId: 'admin-1',
        materialId: 'missing',
        version: 1,
      }),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('should throw 404 MATERIAL_TRANSCRIPT_NOT_FOUND when a sentence does not belong to the lesson', async () => {
    const material = makeMaterial();
    const { repository } = createFixture(material, []);

    await expect(
      repository.update({
        callerId: 'admin-1',
        materialId: material.id,
        version: 1,
        sentences: [{ id: 'other-sentence', vi: 'Sai' }],
      }),
    ).rejects.toMatchObject({
      code: MaterialEx.TranscriptNotFound.code,
      httpStatus: 404,
    });
  });
});
