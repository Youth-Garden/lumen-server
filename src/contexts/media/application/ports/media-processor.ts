import type { MediaPreset } from '../../domain/enums/media.enum';

export interface ProcessedMedia {
  content: Buffer;
  mimeType: string;
  extension: string;
  width: number | null;
  height: number | null;
}

export interface IMediaProcessor {
  /** Throws `MEDIA_INVALID_FILE` when the content does not fit the preset. */
  process(preset: MediaPreset, content: Buffer): Promise<ProcessedMedia>;
}

export const MEDIA_PROCESSOR = Symbol('MEDIA_PROCESSOR');
