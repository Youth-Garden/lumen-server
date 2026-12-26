import type { ExceptionMap } from '../../../../shared/domain/exceptions/app.exception';

export const VocabEx = {
  WordNotFound: {
    code: 'VOCAB_WORD_NOT_FOUND',
    message: 'Word not found',
    httpStatus: 404,
  },
  WordAlreadyExists: {
    code: 'VOCAB_WORD_ALREADY_EXISTS',
    message: 'Word already exists',
    httpStatus: 409,
  },
  FolderNotFound: {
    code: 'VOCAB_FOLDER_NOT_FOUND',
    message: 'Folder not found',
    httpStatus: 404,
  },
  FlashcardAlreadyExists: {
    code: 'VOCAB_FLASHCARD_ALREADY_EXISTS',
    message: 'Word is already in this folder',
    httpStatus: 400,
  },
  FlashcardNotFound: {
    code: 'VOCAB_FLASHCARD_NOT_FOUND',
    message: 'Flashcard not found',
    httpStatus: 404,
  },
  NotFolderOwner: {
    code: 'VOCAB_NOT_FOLDER_OWNER',
    message: 'Not authorized to modify this folder',
    httpStatus: 403,
  },
  ReviewNotFound: {
    code: 'VOCAB_REVIEW_NOT_FOUND',
    message: 'Review not found',
    httpStatus: 404,
  },
  ReviewNotUndoable: {
    code: 'VOCAB_REVIEW_NOT_UNDOABLE',
    message: 'Only the latest review of a word can be undone, within 24 hours',
    httpStatus: 409,
  },
  DeleteImpactChanged: {
    code: 'VOCAB_DELETE_IMPACT_CHANGED',
    message: 'More learners are affected than expected',
    httpStatus: 409,
  },
  ReviewConflict: (ids: string[]) => ({
    code: 'VOCAB_REVIEW_CONFLICT',
    message: 'Some items changed after they were loaded',
    httpStatus: 409,
    errors: ids.map((id) => ({
      field: id,
      message: 'Text changed after it was loaded',
    })),
  }),
  FolderNameTaken: {
    code: 'VOCAB_FOLDER_NAME_TAKEN',
    message: 'A system folder with this name already exists',
    httpStatus: 409,
  },
  TopicNotFound: {
    code: 'VOCAB_TOPIC_NOT_FOUND',
    message: 'Topic not found',
    httpStatus: 404,
  },
  TopicNameTaken: {
    code: 'VOCAB_TOPIC_NAME_TAKEN',
    message: 'A topic with this name already exists in this folder',
    httpStatus: 409,
  },
  TopicOrderChanged: {
    code: 'VOCAB_TOPIC_ORDER_CHANGED',
    message: 'The topics in this folder changed before reordering',
    httpStatus: 409,
  },
  ImportInvalidFile: {
    code: 'IMPORT_INVALID_FILE',
    message: 'The uploaded file is not a valid CSV import file',
    httpStatus: 400,
  },
  ImportTooLarge: {
    code: 'IMPORT_TOO_LARGE',
    message: 'The uploaded CSV file exceeds the 5 MB limit',
    httpStatus: 413,
  },
  ImportHasErrors: {
    code: 'IMPORT_HAS_ERRORS',
    message: 'The CSV file contains validation errors and cannot be imported',
    httpStatus: 400,
  },
  ImportFileChanged: {
    code: 'IMPORT_FILE_CHANGED',
    message: 'The uploaded file differs from the previewed file',
    httpStatus: 409,
  },
  ReportDailyLimit: {
    code: 'VOCAB_REPORT_DAILY_LIMIT',
    message: 'Daily report limit reached',
    httpStatus: 429,
  },
} satisfies ExceptionMap;
