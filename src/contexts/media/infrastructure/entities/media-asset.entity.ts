import { Column, Entity, Unique } from 'typeorm';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { MediaKind, MediaPreset } from '../../domain/enums/media.enum';

@Entity('media_assets')
@Unique('uq_media_assets_checksum_preset', ['checksum', 'preset'])
export class MediaAssetEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 10 })
  kind: MediaKind;

  @Column({ type: 'varchar', length: 20 })
  preset: MediaPreset;

  @Column({ type: 'varchar', length: 500 })
  url: string;

  @Column({ type: 'varchar', length: 255 })
  storageKey: string;

  /** The original name, for display only. */
  @Column({ type: 'varchar', length: 255 })
  fileName: string;

  @Column({ type: 'varchar', length: 50 })
  mimeType: string;

  @Column({ type: 'int' })
  bytes: number;

  @Column({ type: 'int', nullable: true })
  width: number | null;

  @Column({ type: 'int', nullable: true })
  height: number | null;

  /** SHA-256 of the uploaded file. */
  @Column({ type: 'varchar', length: 64 })
  checksum: string;
}
