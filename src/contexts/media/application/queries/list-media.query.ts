import type { MediaFilter } from '../ports/media-asset.repository';

export class ListMediaQuery {
  constructor(public readonly filter: MediaFilter) {}
}
