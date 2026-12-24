import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { AppException } from '../../../../shared/domain/exceptions';
import type {
  IMediaProcessor,
  ProcessedMedia,
} from '../../application/ports/media-processor';
import type { MediaPreset } from '../../domain/enums/media.enum';
import { MediaEx } from '../../domain/exceptions/media.exception';
import { isAcceptedImage, isMp3 } from '../../domain/file-content';
import { ImageRule, PRESET_RULES } from '../../domain/media-presets';

const MAX_PIXELS = 40_000_000;
const QUALITIES = [82, 72, 62, 52, 42, 32];

@Injectable()
export class SharpMediaProcessor implements IMediaProcessor {
  async process(preset: MediaPreset, content: Buffer): Promise<ProcessedMedia> {
    const { image } = PRESET_RULES[preset];
    if (image) return this.convertImage(content, image);

    if (!isMp3(content)) throw new AppException(MediaEx.InvalidFile);
    return {
      content,
      mimeType: 'audio/mpeg',
      extension: 'mp3',
      width: null,
      height: null,
    };
  }

  private async convertImage(
    content: Buffer,
    rule: ImageRule,
  ): Promise<ProcessedMedia> {
    // Checked first, so that no other decoder ever reads the content.
    if (!isAcceptedImage(content)) throw new AppException(MediaEx.InvalidFile);

    const { data, info } = await resize(content, rule);
    for (const quality of QUALITIES) {
      const webp = await sharp(data, { raw: info })
        .webp({ quality })
        .toBuffer();
      if (webp.length <= rule.maxStoredBytes) {
        return {
          content: webp,
          mimeType: 'image/webp',
          extension: 'webp',
          width: info.width,
          height: info.height,
        };
      }
    }
    throw new AppException(MediaEx.InvalidFile);
  }
}

/** Returns plain pixels, so metadata such as the location is gone. */
async function resize(content: Buffer, { width, height, fit }: ImageRule) {
  try {
    return await sharp(content, { limitInputPixels: MAX_PIXELS })
      .autoOrient()
      .resize({ width, height, fit, withoutEnlargement: fit === 'inside' })
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new AppException(MediaEx.InvalidFile);
  }
}
