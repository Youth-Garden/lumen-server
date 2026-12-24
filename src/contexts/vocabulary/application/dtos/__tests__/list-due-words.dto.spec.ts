import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListDueWordsDto } from '../list-due-words.dto';

const FOLDER_ID = 'a1b2c3d4-e5f6-4a8b-9c0d-1e2f3a4b5c6d';

describe('ListDueWordsDto', () => {
  const failedFields = async (query: Record<string, string>) => {
    const errors = await validate(plainToInstance(ListDueWordsDto, query));
    return errors.map((error) => error.property);
  };

  it.each([
    [{}],
    [{ folderId: FOLDER_ID }],
    [{ folderId: FOLDER_ID, topic: 'Travel' }],
  ])('should accept %j', async (query) => {
    expect(await failedFields(query)).toEqual([]);
  });

  it('should require the folder when a topic is given', async () => {
    expect(await failedFields({ topic: 'Travel' })).toEqual(['folderId']);
  });
});
