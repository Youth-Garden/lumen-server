import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('vocab_memory_conversions')
export class MemoryConversionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'timestamptz' })
  convertedAt: Date;

  @Column({ type: 'varchar', length: 30 })
  configId: string;

  @Column({ type: 'jsonb' })
  counts: Record<string, unknown>;
}
