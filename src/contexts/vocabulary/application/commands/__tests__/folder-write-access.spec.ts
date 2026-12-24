import { AppException } from '../../../../../shared/domain/exceptions';
import type { ErrorDefinition } from '../../../../../shared/domain/exceptions/app.exception';
import { Flashcard } from '../../../domain/aggregates/flashcard.aggregate';
import { Folder } from '../../../domain/aggregates/folder.aggregate';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import { CreateFlashcardCommand } from '../create-flashcard.command';
import { CreateFlashcardHandler } from '../create-flashcard.handler';
import { DeleteFlashcardCommand } from '../delete-flashcard.command';
import { DeleteFlashcardHandler } from '../delete-flashcard.handler';
import { DeleteFolderCommand } from '../delete-folder.command';
import { DeleteFolderHandler } from '../delete-folder.handler';
import { UpdateFolderCommand } from '../update-folder.command';
import { UpdateFolderHandler } from '../update-folder.handler';

const USER = 'user-a';
const OTHER = 'user-b';
const NAME = { en: 'Folder' };

const own = Folder.restore('own', NAME, null, USER);
const foreign = Folder.restore('foreign', NAME, null, OTHER);
const systemByFlag = Folder.restore('system', NAME, null, OTHER, null, true);
const systemByCategory = Folder.restore('category', NAME, null, OTHER, NAME);
const systemOwnedByUser = Folder.restore('mine', NAME, null, USER, NAME);

describe('Folder write access', () => {
  const folderRepo = {
    findById: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    findByUserId: jest.fn(),
  };
  const flashcardRepo = {
    findById: jest.fn(),
    findVisibleByIds: jest.fn(),
    findByFolderAndWord: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const wordRepo = {
    findById: jest.fn(),
    findByTerm: jest.fn(),
    findRandom: jest.fn(),
    findAll: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };

  const saveFolder = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    folderRepo.update.mockImplementation(
      async (id: string, change: (folder: Folder) => void) => {
        const folder = (await folderRepo.findById(id)) as Folder | null;
        if (!folder) return false;
        change(folder);
        saveFolder(folder);
        return true;
      },
    );
    wordRepo.findById.mockResolvedValue({ id: 'word-1' });
    flashcardRepo.findByFolderAndWord.mockResolvedValue(null);
    flashcardRepo.findById.mockResolvedValue(
      Flashcard.restore('card-1', 'folder', 'word-1'),
    );
  });

  const operations: Array<{
    name: string;
    run: () => Promise<unknown>;
    write: jest.Mock;
    hiddenError: ErrorDefinition;
  }> = [
    {
      name: 'create flashcard',
      run: () =>
        new CreateFlashcardHandler(flashcardRepo, folderRepo, wordRepo).execute(
          new CreateFlashcardCommand('folder', 'word-1', USER),
        ),
      write: flashcardRepo.save,
      hiddenError: VocabEx.FolderNotFound,
    },
    {
      name: 'delete flashcard',
      run: () =>
        new DeleteFlashcardHandler(flashcardRepo, folderRepo).execute(
          new DeleteFlashcardCommand('card-1', USER),
        ),
      write: flashcardRepo.delete,
      hiddenError: VocabEx.FlashcardNotFound,
    },
    {
      name: 'update folder',
      run: () =>
        new UpdateFolderHandler(folderRepo).execute(
          new UpdateFolderCommand('folder', USER, { en: 'New' }),
        ),
      write: saveFolder,
      hiddenError: VocabEx.FolderNotFound,
    },
    {
      name: 'delete folder',
      run: () =>
        new DeleteFolderHandler(folderRepo).execute(
          new DeleteFolderCommand('folder', USER),
        ),
      write: folderRepo.delete,
      hiddenError: VocabEx.FolderNotFound,
    },
  ];

  describe.each(operations)('$name', ({ run, write, hiddenError }) => {
    it('should write when the user owns the folder', async () => {
      folderRepo.findById.mockResolvedValue(own);

      await run();

      expect(write).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['missing', null],
      ['private to another user', foreign],
    ])('should return not found when folder is %s', async (_label, folder) => {
      folderRepo.findById.mockResolvedValue(folder);

      await expect(run()).rejects.toThrow(new AppException(hiddenError));
      expect(write).not.toHaveBeenCalled();
    });

    it.each([
      ['flagged as system', systemByFlag],
      ['categorized', systemByCategory],
      ['categorized and created by the user', systemOwnedByUser],
    ])('should return forbidden when folder is %s', async (_label, folder) => {
      folderRepo.findById.mockResolvedValue(folder);

      await expect(run()).rejects.toMatchObject({
        code: VocabEx.NotFolderOwner.code,
        httpStatus: 403,
      });
      expect(write).not.toHaveBeenCalled();
    });
  });

  it('should reject a word that is already in the folder', async () => {
    folderRepo.findById.mockResolvedValue(own);
    flashcardRepo.findByFolderAndWord.mockResolvedValue({ id: 'card-1' });

    await expect(operations[0].run()).rejects.toThrow(
      new AppException(VocabEx.FlashcardAlreadyExists),
    );
  });
});
