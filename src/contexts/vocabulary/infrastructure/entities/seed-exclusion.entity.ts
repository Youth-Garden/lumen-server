import { Entity, PrimaryColumn } from 'typeorm';

export enum SeedExclusionKind {
  WORD = 'WORD',
  FOLDER = 'FOLDER',
  TOPIC = 'TOPIC',
  CARD = 'CARD',
  CONTENT = 'CONTENT',
}

/**
 * Items the seed must not create again. The key is the lower-cased term for
 * WORD and CONTENT, the id for FOLDER and TOPIC, and
 * `<folderId>:<lower-cased term>` for CARD.
 */
@Entity('vocab_seed_exclusions')
export class SeedExclusionEntity {
  @PrimaryColumn({
    type: 'varchar',
    length: 10,
    primaryKeyConstraintName: 'pk_vocab_seed_exclusions',
  })
  kind: SeedExclusionKind;

  @PrimaryColumn({
    type: 'varchar',
    length: 255,
    primaryKeyConstraintName: 'pk_vocab_seed_exclusions',
  })
  key: string;
}
