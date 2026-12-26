import '@fastify/multipart';
import { isUUID } from 'class-validator';
import type { FastifyRequest } from 'fastify';
import {
  AppException,
  invalidField,
} from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  ImportTranslationOrigin,
  MAX_IMPORT_BYTES,
} from '../../domain/word-csv';

const TOO_LARGE_CODE = 'FST_REQ_FILE_TOO_LARGE';
const ORIGINS = new Set<string>(Object.values(ImportTranslationOrigin));

export interface ImportPreviewUpload {
  content: Buffer;
}

export interface ImportCommitUpload {
  content: Buffer;
  checksum: string;
  translationOrigin: ImportTranslationOrigin;
  folderId?: string;
  topicId?: string;
}

export async function readImportPreviewUpload(
  request: FastifyRequest,
): Promise<ImportPreviewUpload> {
  if (!request.isMultipart()) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }
  const { content } = await readParts(request, 0);
  if (!content || content.length === 0) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }
  return { content };
}

export async function readImportCommitUpload(
  request: FastifyRequest,
): Promise<ImportCommitUpload> {
  if (!request.isMultipart()) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }
  const { content, fields } = await readParts(request, 6);
  if (!content || content.length === 0) {
    throw new AppException(VocabEx.ImportInvalidFile);
  }

  const checksum = (fields.get('checksum') ?? '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(checksum)) {
    throw invalidField('checksum must be a SHA-256 hex string', 'checksum');
  }

  const originRaw = (
    fields.get('translationOrigin') ?? ImportTranslationOrigin.AI
  ).trim();
  if (!ORIGINS.has(originRaw)) {
    throw invalidField(
      'translationOrigin must be AI or HUMAN',
      'translationOrigin',
    );
  }

  const folderIdRaw = (fields.get('folderId') ?? '').trim();
  const topicIdRaw = (fields.get('topicId') ?? '').trim();
  if (folderIdRaw && !isUUID(folderIdRaw)) {
    throw invalidField('folderId must be a UUID', 'folderId');
  }
  if (topicIdRaw && !isUUID(topicIdRaw)) {
    throw invalidField('topicId must be a UUID', 'topicId');
  }
  if (topicIdRaw && !folderIdRaw) {
    throw invalidField('topicId requires folderId', 'topicId');
  }

  return {
    content,
    checksum,
    translationOrigin: originRaw as ImportTranslationOrigin,
    folderId: folderIdRaw ? folderIdRaw.toLowerCase() : undefined,
    topicId: topicIdRaw ? topicIdRaw.toLowerCase() : undefined,
  };
}

async function readParts(request: FastifyRequest, maxFields: number) {
  let content: Buffer | undefined;
  const fields = new Map<string, string>();
  const limits = {
    files: 1,
    fields: maxFields,
    fieldSize: 200,
    fileSize: MAX_IMPORT_BYTES,
  };
  try {
    for await (const part of request.parts({ limits })) {
      if (part.type === 'field') {
        fields.set(part.fieldname, String(part.value));
        continue;
      }
      if (part.fieldname === 'file') {
        content = await part.toBuffer();
      }
    }
  } catch (error) {
    const isTooLarge =
      error instanceof Error &&
      'code' in error &&
      error.code === TOO_LARGE_CODE;
    throw new AppException(
      isTooLarge ? VocabEx.ImportTooLarge : VocabEx.ImportInvalidFile,
    );
  }
  return { content, fields };
}
