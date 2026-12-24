import type { EntityManager } from 'typeorm';

export enum MediaKind {
  IMAGE = 'IMAGE',
  AUDIO = 'AUDIO',
}

export interface IMediaLibrary {
  /**
   * Throws `MEDIA_NOT_ALLOWED` unless every address belongs to a file of this
   * kind in the library. Call it in the transaction that stores the addresses,
   * so that the files cannot be deleted meanwhile. Leave out addresses that did
   * not change.
   */
  requireAssets(
    manager: EntityManager,
    kind: MediaKind,
    urls: string[],
  ): Promise<void>;
}

export const MEDIA_LIBRARY = Symbol('MEDIA_LIBRARY');
