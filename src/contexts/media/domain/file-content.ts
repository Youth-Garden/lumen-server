/** Reads the type of a file from its content, never from its name. */
export function isAcceptedImage(content: Buffer): boolean {
  const isPng = content
    .subarray(0, 8)
    .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpeg = content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  const isWebp =
    content.toString('latin1', 0, 4) === 'RIFF' &&
    content.toString('latin1', 8, 12) === 'WEBP';
  return isPng || isJpeg || isWebp;
}

const FRAMES_TO_CHECK = 3;
const FRAME_HEADER_BYTES = 4;
const ID3_HEADER_BYTES = 10;
const KBPS_MPEG1 = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
];
const KBPS_MPEG2 = [
  0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160,
];
const MPEG1 = 3;
const MPEG2 = 2;
const MPEG2_5 = 0;
const LAYER_3 = 1;
const SAMPLE_RATES = new Map([
  [MPEG1, [44100, 48000, 32000]],
  [MPEG2, [22050, 24000, 16000]],
  [MPEG2_5, [11025, 12000, 8000]],
]);

/** Checks that several MP3 frames follow each other. */
export function isMp3(content: Buffer): boolean {
  let offset = audioStart(content);
  for (let frame = 0; frame < FRAMES_TO_CHECK; frame++) {
    const length = frameLength(content, offset);
    if (length === null || offset + length > content.length) return false;
    offset += length;
  }
  return true;
}

function audioStart(content: Buffer): number {
  if (
    content.length < ID3_HEADER_BYTES ||
    content.toString('latin1', 0, 3) !== 'ID3'
  ) {
    return 0;
  }
  // The size has seven bits per byte.
  const size = content
    .subarray(6, ID3_HEADER_BYTES)
    .reduce((total, byte) => total * 128 + (byte & 0x7f), 0);
  return ID3_HEADER_BYTES + size;
}

function frameLength(content: Buffer, offset: number): number | null {
  if (offset + FRAME_HEADER_BYTES > content.length) return null;
  const header = content.readUInt32BE(offset);
  if (header >>> 21 !== 0x7ff) return null;

  const version = (header >>> 19) & 3;
  const layer = (header >>> 17) & 3;
  const kbpsTable = version === MPEG1 ? KBPS_MPEG1 : KBPS_MPEG2;
  const kbps = kbpsTable[(header >>> 12) & 15];
  const sampleRate = SAMPLE_RATES.get(version)?.[(header >>> 10) & 3];
  if (layer !== LAYER_3 || !kbps || !sampleRate) return null;

  const padding = (header >>> 9) & 1;
  const samplesPerByte = version === MPEG1 ? 144 : 72;
  return Math.floor((samplesPerByte * kbps * 1000) / sampleRate) + padding;
}
