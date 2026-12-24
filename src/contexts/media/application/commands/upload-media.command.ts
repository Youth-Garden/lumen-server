import type { Permission } from '../../../../shared/constants/enums';
import type { MediaPreset } from '../../domain/enums/media.enum';

export class UploadMediaCommand {
  constructor(
    public readonly preset: MediaPreset,
    public readonly fileName: string,
    public readonly content: Buffer,
    /** Of the person who uploads. */
    public readonly permissions: Permission[],
  ) {}
}
