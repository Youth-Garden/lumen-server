import {
  type SeedExclusionEntity,
  SeedExclusionKind,
} from '../../../contexts/vocabulary/infrastructure/entities/seed-exclusion.entity';
import { termKey } from '../../dataset/ngsl';

// What people removed in the admin app and the seed must not create again.
export class SeedExclusions {
  private readonly keys: Set<string>;

  constructor(rows: SeedExclusionEntity[]) {
    this.keys = new Set(rows.map(({ kind, key }) => `${kind}:${key}`));
  }

  hasWord(term: string): boolean {
    return this.has(SeedExclusionKind.WORD, termKey(term));
  }

  // The word gets no new definitions or examples.
  hasContent(term: string): boolean {
    return this.has(SeedExclusionKind.CONTENT, termKey(term));
  }

  hasFolder(id: string): boolean {
    return this.has(SeedExclusionKind.FOLDER, id);
  }

  hasTopic(id: string): boolean {
    return this.has(SeedExclusionKind.TOPIC, id);
  }

  hasCard(folderId: string, term: string): boolean {
    return this.has(SeedExclusionKind.CARD, `${folderId}:${termKey(term)}`);
  }

  private has(kind: SeedExclusionKind, key: string): boolean {
    return this.keys.has(`${kind}:${key}`);
  }
}
