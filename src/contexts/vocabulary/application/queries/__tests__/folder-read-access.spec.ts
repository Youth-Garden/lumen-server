import { AppException } from '../../../../../shared/domain/exceptions';
import { Folder } from '../../../domain/aggregates/folder.aggregate';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import { MemoryScheduler } from '../../../domain/memory/memory-scheduler';
import { ListFolderFlashcardsHandler } from '../list-folder-flashcards.handler';
import { ListFolderFlashcardsQuery } from '../list-folder-flashcards.query';
import { ListFolderTopicsHandler } from '../list-folder-topics.handler';
import { ListFolderTopicsQuery } from '../list-folder-topics.query';

const USER = 'user-a';
const NAME = { en: 'Folder' };

describe('Folder read access', () => {
  const folderRepo = {
    findById: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    findByUserId: jest.fn(),
  };
  const queryRepo = {
    findFoldersByUserId: jest.fn(),
    findFolderByIdAndUserId: jest.fn(),
    findFolderTopics: jest.fn(),
    findAllTopics: jest.fn(),
    findFolderWords: jest.fn(),
    findMemoryStates: jest.fn(),
    countWordsByLevel: jest.fn(),
    findMissedWords: jest.fn(),
  };
  const calendars = {
    findByUserId: () =>
      Promise.resolve({
        timeZone: 'UTC',
        accountCreatedAt: new Date(0),
        toLocalDate: () => '2026-01-01',
        getStudyTime: (now: Date) => ({ now, endOfDay: now }),
      }),
  };

  beforeEach(() => {
    jest.resetAllMocks();
    queryRepo.findFolderWords.mockResolvedValue({ words: [], total: 0 });
    queryRepo.findMemoryStates.mockResolvedValue(new Map());
  });

  describe.each([
    {
      name: 'topics',
      run: () =>
        new ListFolderTopicsHandler(queryRepo, folderRepo, calendars).execute(
          new ListFolderTopicsQuery('folder', USER),
        ),
      read: queryRepo.findFolderTopics,
    },
    {
      name: 'words',
      run: async () =>
        new ListFolderFlashcardsHandler(
          queryRepo,
          folderRepo,
          calendars,
          await MemoryScheduler.create(),
        ).execute(new ListFolderFlashcardsQuery('folder', USER)),
      read: queryRepo.findFolderWords,
    },
  ])('$name', ({ run, read }) => {
    it.each([
      ['owned by the user', Folder.restore('folder', NAME, null, USER)],
      ['shared', Folder.restore('folder', NAME, null, 'user-b', null, true)],
    ])('should read when folder is %s', async (_label, folder) => {
      folderRepo.findById.mockResolvedValue(folder);

      await run();

      expect(read).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['missing', null],
      ['private to another', Folder.restore('folder', NAME, null, 'user-b')],
    ])('should return not found when folder is %s', async (_label, folder) => {
      folderRepo.findById.mockResolvedValue(folder);

      await expect(run()).rejects.toThrow(
        new AppException(VocabEx.FolderNotFound),
      );
      expect(read).not.toHaveBeenCalled();
    });
  });
});
