import { AppException } from '../../../../../shared/domain/exceptions';
import { Folder } from '../../../domain/aggregates/folder.aggregate';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import { ListDueWordsHandler } from '../list-due-words.handler';
import { ListDueWordsQuery } from '../list-due-words.query';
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
    findFlashcardsByFolderAndTopic: jest.fn(),
    findDueWords: jest.fn(),
    getOverview: jest.fn(),
  };

  beforeEach(() => jest.resetAllMocks());

  describe.each([
    {
      name: 'topics',
      run: () =>
        new ListFolderTopicsHandler(queryRepo, folderRepo).execute(
          new ListFolderTopicsQuery('folder', USER),
        ),
      read: queryRepo.findFolderTopics,
    },
    {
      name: 'words',
      run: () =>
        new ListFolderFlashcardsHandler(queryRepo, folderRepo).execute(
          new ListFolderFlashcardsQuery('folder', USER),
        ),
      read: queryRepo.findFlashcardsByFolderAndTopic,
    },
    {
      name: 'due words',
      run: () =>
        new ListDueWordsHandler(queryRepo, folderRepo).execute(
          new ListDueWordsQuery(USER, 'folder'),
        ),
      read: queryRepo.findDueWords,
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

  it('should not look up a folder when due words are requested without one', async () => {
    await new ListDueWordsHandler(queryRepo, folderRepo).execute(
      new ListDueWordsQuery(USER),
    );

    expect(folderRepo.findById).not.toHaveBeenCalled();
    expect(queryRepo.findDueWords).toHaveBeenCalledTimes(1);
  });
});
