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
} satisfies ExceptionMap;
