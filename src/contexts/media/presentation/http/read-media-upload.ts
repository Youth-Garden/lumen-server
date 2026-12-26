import '@fastify/multipart';
import type { FastifyRequest } from 'fastify';
import { AppException, CommonEx } from '../../../../shared/domain/exceptions';
import { ErrorItem } from '../../../../shared/presentation/response/error-item';
import { MediaPreset } from '../../domain/enums/media.enum';
import { MediaEx } from '../../domain/exceptions/media.exception';
import { MAX_UPLOAD_BYTES } from '../../domain/media-presets';

const MAX_FILE_NAME_LENGTH = 255;
const TOO_LARGE_CODE = 'FST_REQ_FILE_TOO_LARGE';
const PRESETS = Object.values(MediaPreset);

export interface MediaUpload {
  preset: MediaPreset;
  fileName: string;
  content: Buffer;
}

/** The two parts may come in any order. */
export async function readMediaUpload(
  request: FastifyRequest,
): Promise<MediaUpload> {
  if (!request.isMultipart()) throw new AppException(MediaEx.InvalidFile);
  const { file, presetValue } = await readParts(request);

  const preset = PRESETS.find((value) => value === presetValue);
  if (!preset) {
    throw new AppException({
      ...CommonEx.ValidationError,
      errors: [
        new ErrorItem(`preset must be one of ${PRESETS.join(', ')}`, 'preset'),
      ],
    });
  }
  if (!file || file.content.length === 0) {
    throw new AppException(MediaEx.InvalidFile);
  }
  return { preset, ...file };
}

async function readParts(request: FastifyRequest) {
  let file: Omit<MediaUpload, 'preset'> | undefined;
  let presetValue: unknown;
  const limits = {
    files: 1,
    fields: 1,
    fieldSize: 100,
    fileSize: MAX_UPLOAD_BYTES,
  };
  try {
    for await (const part of request.parts({ limits })) {
      if (part.type === 'field') {
        if (part.fieldname === 'preset') presetValue = part.value;
        continue;
      }
      const content = await part.toBuffer();
      if (part.fieldname === 'file') {
        file = { fileName: cleanFileName(part.filename), content };
      }
    }
  } catch (error) {
    const isTooLarge =
      error instanceof Error &&
      'code' in error &&
      error.code === TOO_LARGE_CODE;
    throw new AppException(isTooLarge ? MediaEx.TooLarge : MediaEx.InvalidFile);
  }
  return { file, presetValue };
}

function cleanFileName(name: string | undefined): string {
  const cleaned = (name ?? '')
    .normalize('NFC')
    .replace(/\p{Cc}/gu, '')
    .trim();
  return [...cleaned].slice(0, MAX_FILE_NAME_LENGTH).join('') || 'file';
}
