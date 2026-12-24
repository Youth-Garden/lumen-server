import { randomBytes } from 'crypto';
import sharp from 'sharp';
import { MediaPreset } from '../../../domain/enums/media.enum';
import { SharpMediaProcessor } from '../sharp-media-processor';

const processor = new SharpMediaProcessor();
const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#208040' } });
const noise = (width: number, height: number) =>
  sharp(randomBytes(width * height * 3), {
    raw: { width, height, channels: 3 },
  });
const invalid = { code: 'MEDIA_INVALID_FILE', httpStatus: 400 };

describe('SharpMediaProcessor', () => {
  it.each([
    [MediaPreset.WORD_IMAGE, 2000, 1000, 512, 256],
    [MediaPreset.TOPIC_IMAGE, 100, 80, 100, 80],
    [MediaPreset.FOLDER_COVER, 500, 900, 1200, 675],
    [MediaPreset.BANNER_IMAGE, 3000, 1000, 1200, 675],
  ])(
    'should convert a %s of %i by %i to WebP of %i by %i',
    async (preset, width, height, storedWidth, storedHeight) => {
      const result = await processor.process(
        preset,
        await picture(width, height).jpeg().toBuffer(),
      );

      expect(result).toMatchObject({
        mimeType: 'image/webp',
        extension: 'webp',
        width: storedWidth,
        height: storedHeight,
      });
      await expect(sharp(result.content).metadata()).resolves.toMatchObject({
        format: 'webp',
        width: storedWidth,
        height: storedHeight,
      });
    },
  );

  it('should turn the picture upright and drop its metadata', async () => {
    const content = await picture(200, 100)
      .withExif({
        IFD0: { Copyright: 'marked-author' },
        IFD3: { GPSLatitude: '10/1 46/1 0/1' },
      })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    expect((await sharp(content).metadata()).exif).toBeDefined();

    const result = await processor.process(MediaPreset.WORD_IMAGE, content);

    expect(result).toMatchObject({ width: 100, height: 200 });
    const metadata = await sharp(result.content).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(metadata.icc).toBeUndefined();
    expect(result.content.includes('marked-author')).toBe(false);
  });

  it('should lower the quality until the picture is small enough', async () => {
    const content = await noise(400, 300).png().toBuffer();

    const result = await processor.process(MediaPreset.WORD_IMAGE, content);

    expect(result.content.length).toBeLessThanOrEqual(60 * 1024);
  });

  it('should refuse a picture that cannot be made small enough', async () => {
    const content = await noise(1200, 675).jpeg().toBuffer();

    await expect(
      processor.process(MediaPreset.BANNER_IMAGE, content),
    ).rejects.toMatchObject(invalid);
  });

  it('should refuse content that is not a sound picture', async () => {
    const png = await noise(100, 100).png().toBuffer();
    const contents = [
      Buffer.from('<script>alert(1)</script>'),
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      await picture(10, 10).gif().toBuffer(),
      await picture(10, 10).tiff().toBuffer(),
      png.subarray(0, png.length / 2),
      Buffer.concat([png.subarray(0, 8), Buffer.from('<script>')]),
    ];

    for (const content of contents) {
      await expect(
        processor.process(MediaPreset.WORD_IMAGE, content),
      ).rejects.toMatchObject(invalid);
    }
  });

  it('should refuse a picture with more than 40 megapixels', async () => {
    const content = await picture(8000, 5001).png().toBuffer();
    expect(content.length).toBeLessThan(5 * 1024 * 1024);

    await expect(
      processor.process(MediaPreset.WORD_IMAGE, content),
    ).rejects.toMatchObject(invalid);
  });
});
